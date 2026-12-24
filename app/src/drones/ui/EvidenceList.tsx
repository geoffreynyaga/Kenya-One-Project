import type { EvidenceItem, Finding } from "../model/evaluate";

const GROUPS: { finding: Finding; title: string; tone: string }[] = [
  { finding: "not-met", title: "Not met", tone: "text-accent-dark" },
  { finding: "met", title: "Met", tone: "text-ink" },
  { finding: "not-checked", title: "Not checked", tone: "text-ink-muted" },
];

/** Findings in three groups, so an unknown never reads as a pass. */
export function EvidenceList({ items }: { items: EvidenceItem[] }) {
  return (
    <div className="flex max-w-[860px] flex-col gap-6">
      {GROUPS.map(({ finding, title, tone }) => {
        const rows = items.filter((item) => item.finding === finding);
        return rows.length ? (
          <section key={finding} aria-labelledby={`evidence-${finding}`}>
            <h2
              id={`evidence-${finding}`}
              className={`m-0 mb-1 text-lead font-semibold ${tone}`}
            >
              {title}
            </h2>
            <dl className="m-0">
              {rows.map(({ id, label, detail }) => (
                <div
                  key={id}
                  className="grid gap-x-6 gap-y-1 border-b border-studio-fill py-2.5 text-copy leading-[1.5] sm:grid-cols-[220px_minmax(0,1fr)]"
                >
                  <dt className="text-ink">{label}</dt>
                  <dd className="m-0 text-ink-muted">{detail}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null;
      })}
    </div>
  );
}
