import { toText } from "../model/fields";

/** Share of a part's strength that its load takes, as a bar. */
export function StrengthUsed({
  label,
  share,
  detail,
}: {
  label: string;
  share: number;
  detail: string;
}) {
  const over = share > 1;
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <span>{label}</span>
        <span
          className={`font-medium ${over ? "text-accent-dark" : "text-ink"}`}
        >
          {toText(share * 100, 1)}%
        </span>
      </div>
      <div className="my-1 h-1 rounded-full bg-studio-fill">
        <div
          className={`h-1 rounded-full ${over ? "bg-accent" : "bg-ink"}`}
          style={{ width: `${Math.min(100, share * 100)}%` }}
        />
      </div>
      <p className="m-0 text-small text-ink-muted">{detail}</p>
    </>
  );
}
