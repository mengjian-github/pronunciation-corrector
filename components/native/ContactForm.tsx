"use client";

// The contact form the platform floor requires: it posts to the site's own
// Worker (/api/contact) and writes the outcome into the visible status line.

import { useState } from "react";

type State = "idle" | "sending" | "sent" | "error";

export default function ContactForm() {
  const [state, setState] = useState<State>("idle");
  const [status, setStatus] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setState("sending");
    setStatus("Sending…");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(data.get("name") || ""),
          email: String(data.get("email") || ""),
          message: String(data.get("message") || ""),
        }),
      });
      const result = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (response.ok && result?.ok) {
        setState("sent");
        setStatus("Your message was stored. We reply to the email you gave.");
        form.reset();
      } else if (result?.error === "invalid_email") {
        setState("error");
        setStatus("That email address does not look valid — please check it and send again.");
      } else if (result?.error === "invalid_message") {
        setState("error");
        setStatus("Please write a message before sending.");
      } else {
        setState("error");
        setStatus("The message could not be stored right now. Please try again in a moment.");
      }
    } catch {
      setState("error");
      setStatus("The message could not be sent — check your connection and try again.");
    }
  }

  return (
    <form className="pc-contact-form" data-shipsite-contact onSubmit={onSubmit}>
      <div className="pc-contact-row">
        <label className="pc-contact-field">
          <span>Name (optional)</span>
          <input type="text" name="name" autoComplete="name" maxLength={200} />
        </label>
        <label className="pc-contact-field">
          <span>Your email</span>
          <input type="email" name="email" required autoComplete="email" maxLength={320} />
        </label>
      </div>
      <label className="pc-contact-field">
        <span>Message</span>
        <textarea name="message" required rows={6} maxLength={10000} />
      </label>
      <p className="pc-cta-row">
        <button type="submit" className="ss-primary pc-cta" disabled={state === "sending"}>
          {state === "sending" ? "Sending…" : "Send message"}
        </button>
      </p>
      <p data-shipsite-status role="status" aria-live="polite" className="pc-contact-status">
        {status}
      </p>
    </form>
  );
}
