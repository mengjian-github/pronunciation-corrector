// Shared copy renderer for the site's pages. Approved copy arrives as plain
// markdown-ish text ([label](href), **strong**, paragraphs separated by blank
// lines); these helpers render it in the approved design without altering a
// word of it.

import type { ReactNode } from "react";

function renderInline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) out.push(text.slice(last, match.index));
    if (match[1]) {
      out.push(
        <a href={match[2]} key={`${keyBase}-l${i}`}>
          {match[1]}
        </a>,
      );
    } else {
      out.push(<strong key={`${keyBase}-b${i}`}>{match[3]}</strong>);
    }
    last = match.index + match[0].length;
    i += 1;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Prose({ text, className }: { text: string; className?: string }) {
  const paragraphs = text.split(/\n\n+/).filter(Boolean);
  return (
    <div className={className ? `pc-prose ${className}` : "pc-prose"}>
      {paragraphs.map((p, i) => (
        <p key={i}>{renderInline(p, `p${i}`)}</p>
      ))}
    </div>
  );
}

type TableSpec = { columns?: string[]; rows?: Array<{ cells: string[]; status?: string }> };
type ListSpec = Array<{ title?: string; body?: string }>;
type SectionLike = {
  id?: string;
  title?: string;
  body?: string;
  image?: { src: string; alt: string; caption?: string };
  items?: ListSpec;
  steps?: ListSpec;
  table?: TableSpec;
};

export function SectionContent({ section }: { section: SectionLike }) {
  return (
    <>
      {section.body ? <Prose text={section.body} className="pc-section-lede" /> : null}
      {section.steps ? (
        <ol className="pc-steps">
          {section.steps.map((step, i) => (
            <li key={i}>
              <h3>{step.title}</h3>
              <Prose text={step.body || ""} />
            </li>
          ))}
        </ol>
      ) : null}
      {section.items ? (
        <ul className="pc-items">
          {section.items.map((item, i) => (
            <li key={i}>
              <h3>{item.title}</h3>
              <Prose text={item.body || ""} />
            </li>
          ))}
        </ul>
      ) : null}
      {section.image ? (
        <figure className="pc-figure">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={section.image.src} alt={section.image.alt} loading="lazy" />
          {section.image.caption ? <figcaption>{section.image.caption}</figcaption> : null}
        </figure>
      ) : null}
      {section.table ? (
        <div className="ss-scroll pc-table-wrap">
          <table className="pc-table">
            <thead>
              <tr>
                {(section.table.columns || []).map((col, i) => (
                  <th key={i} scope="col">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(section.table.rows || []).map((row, i) => (
                <tr key={i}>
                  {row.cells.map((cell, j) => (
                    <td key={j}>{renderInline(cell, `r${i}c${j}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  );
}
