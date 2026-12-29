// Shared shell for the site's composed content pages: the approved hero copy
// first, then every section of the approved copy in its order, then the FAQ.
// Legal pages and the contact page reuse it; the contact page passes its form
// as children.

import type { ReactNode } from "react";

import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { SiteEvents } from "@/components/SiteEvents";
import { SectionContent, Prose } from "@/components/site/prose";
import { uiStringsFor } from "@/lib/ui-strings";
import type { Route } from "@/lib/site-config";
import type { NativeRouteProps } from "@/components/native/registry";

export default function ContentPage({
  content,
  config,
  route,
  children,
}: NativeRouteProps & { children?: ReactNode }) {
  const language = config.language || "en";
  const currentPath = (route as Route).path;
  const t = uiStringsFor(language);
  const sections = content.sections || [];
  const ctas = content.ctas || [];
  const faq = content.faq || [];

  return (
    <>
      <a className="ss-skip" href="#main">
        {t.skipToContent}
      </a>
      <SiteHeader config={config} currentPath={currentPath} />
      <main id="main" className="pc-page">
        <div className="pc-legal">
          <header className="pc-legal-head">
            <h1>{content.h1}</h1>
            <Prose text={content.heroText || ""} />
            {ctas.length ? (
              <p className="pc-cta-row">
                {ctas.map((cta) => (
                  <a
                    key={cta.href}
                    href={cta.href}
                    className={cta.primary ? "ss-primary pc-cta" : "ss-secondary pc-cta"}
                  >
                    {cta.label}
                  </a>
                ))}
              </p>
            ) : null}
            {children}
          </header>

          {sections.map((section, i) => (
            <section
              key={section.id || i}
              className="pc-section"
              id={section.id || undefined}
              aria-labelledby={section.id ? `${section.id}-title` : undefined}
            >
              {section.title ? (
                <h2 id={section.id ? `${section.id}-title` : undefined}>{section.title}</h2>
              ) : null}
              <SectionContent section={section} />
            </section>
          ))}

          {faq.length ? (
            <section className="pc-section" id="faq" aria-labelledby="faq-title">
              <h2 id="faq-title">FAQ</h2>
              <div className="pc-faq">
                {faq.map((item, i) => (
                  <details className="pc-faq-item" key={i}>
                    <summary>{item.question}</summary>
                    <Prose text={item.answer} />
                  </details>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </main>
      <SiteFooter config={config} />
      <SiteEvents />
    </>
  );
}
