"use client";

// The phone drawer behind the header's menu button. The header itself is a
// server component; only this button and the drawer's open state need a client.
import { useState } from "react";
import { uiStringsFor } from "@/lib/ui-strings";

export type MenuNavItem = { label: string; href: string; current?: boolean };

export function SiteMenuButton({ items, language }: { items: MenuNavItem[]; language: string }) {
  const t = uiStringsFor(language);
  const [open, setOpen] = useState(false);
  return (
    <div className="pc-menu">
      <button
        type="button"
        className="pc-burger"
        aria-expanded={open}
        aria-controls="pc-mobile-nav"
        aria-label={open ? t.menuCloseLabel : t.menuLabel}
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          {open ? (
            <path d="M4 4l12 12M16 4L4 16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          ) : (
            <path d="M2.5 5h15M2.5 10h15M2.5 15h15" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          )}
        </svg>
        <span aria-hidden="true">{open ? "Close" : "Menu"}</span>
      </button>
      {open && (
        <nav id="pc-mobile-nav" className="pc-drawer" aria-label="Mobile">
          <ul>
            {items.map((it) => (
              <li key={it.href}>
                <a href={it.href} aria-current={it.current ? "page" : undefined} onClick={() => setOpen(false)}>
                  {it.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
