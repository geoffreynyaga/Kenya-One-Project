import type { Check } from "../model/energy";

/** Each requirement with its two numbers, and whether it is met. */
export function CheckList({ checks }: { checks: Check[] }) {
  return (
    <ul className="m-0 max-w-[760px] list-none p-0">
      {checks.map(({ id, label, passed, detail }) => (
        <li
          key={id}
          className="grid grid-cols-[64px_minmax(0,1fr)] gap-x-4 border-b border-rule-soft py-2.5 text-value sm:grid-cols-[64px_180px_minmax(0,1fr)]"
        >
          <span
            className={`font-mono text-note uppercase ${
              passed ? "text-ink-label" : "text-accent-dark"
            }`}
          >
            {passed ? "Met" : "Not met"}
          </span>
          <span className="text-ink">{label}</span>
          <span className="font-mono text-ink-body max-sm:col-start-2">
            {detail}
          </span>
        </li>
      ))}
    </ul>
  );
}
