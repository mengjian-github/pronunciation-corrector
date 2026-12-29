// Shared Stripe fulfillment: takes an ALREADY VERIFIED Stripe event (no
// signature or relay-secret check inside — /api/pay/webhook verifies
// STRIPE_WEBHOOK_SECRET, the platform relay verifies OWNER_RELAY_SECRET)
// and applies the order/business effect exactly once.
//
// - checkout.session.completed / checkout.session.async_payment_succeeded
//   with payment_status=paid grant the order; an unpaid session stays
//   pending (no effect).
// - charge.refunded marks the order refunded.
// - Dedupe by Stripe event id AND by order/business effect across both
//   entry points, so a webhook retry and a relayed copy of the same event
//   cannot grant twice.
// - Returns { received: true } only after the DB writes commit; throws on
//   failure so the caller can retry.

const PROJECT_CHECKOUT_TYPE = "shipsite_checkout";

async function recordEvent(env, event, orderId) {
  await env.DB.prepare(
    // OR IGNORE: a concurrent relayed copy of the same event can pass the
    // SELECT dedupe above; the second write must not throw.
    "INSERT OR IGNORE INTO shipsite_payment_events (stripe_event_id, event_type, order_id, processed_at) VALUES (?, ?, ?, ?)"
  )
    .bind(String(event.id || ""), String(event.type || ""), String(orderId || ""), new Date().toISOString())
    .run();
}

async function upsertOrderFromSession(env, session, tierId) {
  const sessionId = String(session.id || "");
  const orderId = String(session.metadata?.order_id || "");
  const id = orderId || sessionId;
  const now = new Date().toISOString();
  const amountUsd =
    typeof session.amount_total === "number" ? session.amount_total / 100 : 0;
  const period = String(session.metadata?.shipsite_period || session.metadata?.period || "");
  // Atomic, idempotent grant keyed by Stripe session: a second copy of the
  // event finds the row already 'paid' and changes nothing.
  await env.DB.prepare(
    `INSERT INTO shipsite_orders
       (id, stripe_session_id, stripe_subscription_id, user_sub, user_email, tier_id, period,
        amount_usd, amount_total, currency, livemode, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       status = 'paid',
       stripe_subscription_id = COALESCE(excluded.stripe_subscription_id, shipsite_orders.stripe_subscription_id),
       updated_at = excluded.updated_at
     WHERE shipsite_orders.status != 'paid'`
  )
    .bind(
      id,
      sessionId,
      typeof session.subscription === "string" ? session.subscription : null,
      String(session.metadata?.shipsite_user_sub || session.client_reference_id || ""),
      String(session.customer_details?.email || session.customer_email || session.metadata?.shipsite_email || ""),
      String(tierId || ""),
      period,
      amountUsd,
      typeof session.amount_total === "number" ? session.amount_total : 0,
      String(session.currency || "usd"),
      session.livemode ? 1 : 0,
      now,
      now
    )
    .run();
  return id;
}

async function applyRefund(env, event) {
  const charge = event.data?.object || {};
  const sessionId = String(charge.metadata?.checkout_session_id || charge.checkout_session_id || "");
  if (!sessionId) return null;
  const rows = await env.DB.prepare(
    "SELECT id, status FROM shipsite_orders WHERE stripe_session_id = ?"
  )
    .bind(sessionId)
    .all();
  const order = rows.results?.[0];
  if (!order) return null;
  await env.DB.prepare(
    "UPDATE shipsite_orders SET status = 'refunded', updated_at = ? WHERE id = ? AND status = 'paid'"
  )
    .bind(new Date().toISOString(), order.id)
    .run();
  return order.id;
}

export async function fulfillStripeEvent(event, env) {
  if (!env.DB) throw new Error("database_unavailable");
  const type = String(event.type || "");
  const handled =
    type === "checkout.session.completed" ||
    type === "checkout.session.async_payment_succeeded" ||
    type === "checkout.session.async_payment_failed" ||
    type === "charge.refunded";
  // Unrelated notifications are acknowledged without side effects.
  if (!handled) return { received: true };

  // Dedupe by Stripe event id across webhook and relay.
  const seen = await env.DB.prepare(
    "SELECT stripe_event_id FROM shipsite_payment_events WHERE stripe_event_id = ?"
  )
    .bind(String(event.id || ""))
    .all();
  if (seen.results?.length) return { received: true, duplicate: true };

  if (type === "charge.refunded") {
    const orderId = await applyRefund(env, event);
    if (orderId) await recordEvent(env, event, orderId);
    return { received: true };
  }

  const session = event.data?.object || {};
  // A checkout that belongs to another project (or no project) is never
  // granted here; the caller still acknowledges it.
  const project = String(session.metadata?.shipsite_project_id || "");
  if (!project || project !== String(env.SHIPSITE_PROJECT_ID || "")) {
    await recordEvent(env, event, "");
    return { received: true, ignored: true };
  }

  if (
    type === "checkout.session.completed" ||
    type === "checkout.session.async_payment_succeeded"
  ) {
    if (session.payment_status !== "paid") {
      // Unpaid session stays pending; no grant, no event row so a later
      // async_payment_succeeded copy is processed.
      return { received: true, pending: true };
    }
    const tierId = String(
      session.metadata?.shipsite_tier_id ||
        session.subscription_data?.metadata?.shipsite_tier_id ||
        ""
    );
    const orderId = await upsertOrderFromSession(env, session, tierId);
    await recordEvent(env, event, orderId);
    return { received: true, orderId };
  }

  // checkout.session.async_payment_failed: mark pending order failed.
  const orderId = String(session.metadata?.order_id || session.id || "");
  await env.DB.prepare(
    "UPDATE shipsite_orders SET status = 'failed', updated_at = ? WHERE id = ? AND status = 'pending'"
  )
    .bind(new Date().toISOString(), orderId)
    .run();
  await recordEvent(env, event, orderId);
  return { received: true };
}
