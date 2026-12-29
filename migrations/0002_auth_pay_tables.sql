-- Sessions written by the platform auth bridge (lib/shipsite-auth.mjs) and
-- read by the site's /api/auth/me and /api/auth/logout, plus first-party
-- payment records shared by /api/pay/webhook and the platform relay.
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_sub TEXT NOT NULL,
  user_email TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_sessions_token_hash ON shipsite_sessions (token_hash);

CREATE TABLE IF NOT EXISTS shipsite_orders (
  id TEXT PRIMARY KEY,
  stripe_session_id TEXT UNIQUE,
  stripe_subscription_id TEXT,
  user_sub TEXT NOT NULL DEFAULT '',
  user_email TEXT NOT NULL DEFAULT '',
  tier_id TEXT NOT NULL DEFAULT '',
  period TEXT NOT NULL DEFAULT '',
  amount_usd REAL NOT NULL DEFAULT 0,
  amount_total INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'usd',
  livemode INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_orders_user_sub ON shipsite_orders (user_sub);

CREATE TABLE IF NOT EXISTS shipsite_payment_events (
  stripe_event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  order_id TEXT NOT NULL DEFAULT '',
  processed_at TEXT NOT NULL
);
