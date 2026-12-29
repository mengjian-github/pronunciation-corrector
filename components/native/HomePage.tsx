// Home — the drill itself first, in the approved first screen: one compact
// headline line over the bench, the cobalt stage behind it, and the long copy
// below in the page's own arc.

import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { SiteEvents } from "@/components/SiteEvents";
import ListenRepeatCompare from "@/components/native/tools/ListenRepeatCompare";
import { SectionContent, Prose } from "@/components/site/prose";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";

// Sections the design draws as one two-column row.
const PAIRS: string[][] = [
  ["second-take", "self-check"],
  ["ear-training", "routine"],
];

export default function HomePage({ content, config }: NativeRouteProps) {
  const language = config.language || "en";
  const t = uiStringsFor(language);
  const sections = content.sections || [];

  // Group the paired sections into one row, keep the rest single, in order.
  const blocks: Array<{ kind: "single" | "pair"; ids: string[] }> = [];
  for (const section of sections) {
    const id = section.id || "";
    if (blocks.some((b) => b.ids.includes(id))) continue;
    const pair = PAIRS.find((p) => p.includes(id));
    if (pair && sections.some((s) => s.id === pair.find((x) => x !== id))) {
      blocks.push({ kind: "pair", ids: pair });
    } else {
      blocks.push({ kind: "single", ids: [id] });
    }
  }

  const byId = new Map(sections.map((s) => [s.id || "", s]));

  return (
    <>
      <a className="ss-skip" href="#main">
        {t.skipToContent}
      </a>
      <SiteHeader config={config} currentPath="/" />
      <main id="main" className="pc-page">
        <section className="pc-stage" id="drill" aria-labelledby="pc-home-title">
          <div className="pc-stage-inner">
            <h1 id="pc-home-title" className="pc-stage-title">
              {content.h1}
            </h1>
            <ListenRepeatCompare strings={uiStringsFor(language)} />
          </div>
        </section>

        <div className="pc-body">
          <section className="pc-section pc-hero-intro">
            <Prose text={content.heroText || ""} className="pc-intro-lede" />
            {(content.ctas || []).length ? (
              <p className="pc-cta-row">
                {(content.ctas || []).map((cta) => (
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
          </section>

          {blocks.map((block, i) => {
            const first = byId.get(block.ids[0]);
            if (!first) return null;
            if (first.id === "export-notes") {
              return (
                <section className="pc-section pc-band" key={i} id={first.id}>
                  <h2>{first.title}</h2>
                  <SectionContent section={first} />
                </section>
              );
            }
            if (first.id === "start") {
              return (
                <section className="pc-section pc-closing" key={i} id={first.id}>
                  <h2>{first.title}</h2>
                  <SectionContent section={first} />
                </section>
              );
            }
            if (block.kind === "pair") {
              const second = byId.get(block.ids[1]);
              return (
                <section className="pc-section" key={i} id={first.id}>
                  <div className="pc-two-col">
                    <div className="pc-col">
                      <h2>{first.title}</h2>
                      <SectionContent section={first} />
                    </div>
                    {second ? (
                      <div className="pc-col" id={second.id}>
                        <h2>{second.title}</h2>
                        <SectionContent section={second} />
                      </div>
                    ) : null}
                  </div>
                </section>
              );
            }
            return (
              <section className="pc-section" key={i} id={first.id}>
                <h2>{first.title}</h2>
                <SectionContent section={first} />
              </section>
            );
          })}

          {(content.faq || []).length ? (
            <section className="pc-section" id="faq">
              <h2>Frequently asked questions</h2>
              <div className="pc-faq">
                {(content.faq || []).map((item, i) => (
                  <details key={i} className="pc-faq-item">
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
