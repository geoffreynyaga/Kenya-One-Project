import React from "react";

import { Hint, HintSpec } from "./Hint";

/** One labelled figure in a panel of results. */
export function ValueRow({
  id,
  label,
  value,
  hint,
  emphasis = false,
  note,
}: {
  id: string;
  label: string;
  value: React.ReactNode;
  hint?: Omit<HintSpec, "label">;
  /** The row a panel exists to show, such as its total. */
  emphasis?: boolean;
  /** A short aside after the label, e.g. "not in average". */
  note?: string;
}) {
  return (
    <div
      className={`flex min-h-[36px] items-center justify-between gap-3 border-t border-studio-fill py-1.5 first:border-t-0 ${
        emphasis ? "font-semibold text-ink" : ""
      }`}
    >
      <dt className="flex min-w-0 items-center gap-2">
        <span className="min-w-0">
          {label}
          {note ? <span className="text-ink-muted"> {note}</span> : null}
        </span>
        {hint ? <Hint inputId={id} spec={{ ...hint, label }} /> : null}
      </dt>
      <dd className="m-0 shrink-0 text-right font-semibold text-ink">{value}</dd>
    </div>
  );
}

export default ValueRow;
