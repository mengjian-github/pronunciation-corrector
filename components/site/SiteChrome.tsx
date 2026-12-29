"use client";

import { usePathname } from "next/navigation";
import { SiteMenuButton } from "./SiteMenu";
import { uiStringsFor } from "@/lib/ui-strings";
import type { SiteConfig } from "@/lib/site-config";

// The site's shared chrome. Every page renders <SiteHeader/> and <SiteFooter/>
// itself, after the skip link and around <main id="main">. The look is the
// approved design's: a quiet warm-paper bar, logo left, one short nav group,
// the free badge at the right end.

type ChromeProps = { config: SiteConfig; currentPath?: string };

function navItems(config: SiteConfig, currentPath?: string) {
  const path = currentPath || "/";
  return (config.nav || []).map((item) => ({
    label: item.label,
    href: item.href,
    current: item.href === path || (item.href !== "/" && path.startsWith(item.href)),
  }));
}

export function SiteHeader({ config, currentPath }: ChromeProps) {
  const language = config.language || "en";
  const t = uiStringsFor(language);
  const items = navItems(config, currentPath);
  return (
    <header className="ss-header">
      <div className="ss-header-inner">
        <a href="/" className="ss-brand" aria-label={t.homeLinkLabel}>
          <img className="brand-logo" src={config.brandLogo ?? "/brand/logo.svg"} alt="" width={34} height={34} />
          <span className="ss-brand-name">{config.brandName}</span>
        </a>
        <nav className="ss-nav" aria-label="Site">
          <ul>
            {items.map((item) => (
              <li key={item.href}>
                <a href={item.href} aria-current={item.current ? "page" : undefined}>
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ss-header-end">
          <span className="ss-free-badge">{t.freeBadge}</span>
          <SiteMenuButton items={items} language={language} />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: ChromeProps) {
  const language = config.language || "en";
  const t = uiStringsFor(language);
  return (
    <footer className="ss-footer">
      <div className="ss-footer-inner">
        <div className="ss-footer-brand">
          <a href="/" className="ss-brand" aria-label={t.homeLinkLabel}>
            <img className="brand-logo" src={config.brandLogo ?? "/brand/logo.svg"} alt="" width={30} height={30} />
            <span className="ss-brand-name">{config.brandName}</span>
          </a>
          <p className="ss-footer-note">{config.footerNote}</p>
        </div>
        {(config.footerGroups || []).map((group) => (
          <div className="ss-footer-group" key={group.title}>
            <h2>{group.title}</h2>
            <ul>
              {group.links.map((link) => (
                <li key={link.href}>
                  <a href={link.href}>{link.label}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </footer>
  );
}
