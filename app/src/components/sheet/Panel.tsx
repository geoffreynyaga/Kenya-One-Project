import type { ReactNode } from "react";

import { Hint, type HintSpec } from "./Hint";

function Heading({
  id,
  title,
  hint,
  aside,
}: {
  id: string;
  title: string;
  hint?: Omit<HintSpec, "label">;
  aside?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <div className="flex items-center gap-2">
        <h2 className="m-0 text-[16px] font-semibold text-ink">{title}</h2>
        {hint ? <Hint inputId={id} spec={{ ...hint, label: title }} /> : null}
      </div>
      {aside ? <span className="text-small text-ink-muted">{aside}</span> : null}
    </div>
  );
}

/** A titled block of figures or a table, on a panel. */
export function Panel({
  id,
  title,
  hint,
  aside,
  flush = false,
  className = "",
  children,
}: {
  id?: string;
  title: string;
  hint?: Omit<HintSpec, "label">;
  aside?: ReactNode;
  /** A table that runs to the panel's edges. */
  flush?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const key = id ?? title.replace(/\W+/g, "-");
  return (
    <section className={`studio-panel min-w-0 overflow-clip ${className}`}>
      <div className="px-5 pb-2 pt-4">
        <Heading id={key} title={title} hint={hint} aside={aside} />
      </div>
      {flush ? children : <div className="px-5 pb-4">{children}</div>}
    </section>
  );
}

/** A chart or drawing, straight on the canvas. */
export function Figure({
  id,
  title,
  body,
  cite,
  aside,
  children,
}: {
  id: string;
  title: string;
  body: string;
  cite?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <figure className="m-0 min-w-0">
      <figcaption className="mb-1">
        <Heading id={id} title={title} hint={{ body, cite }} aside={aside} />
      </figcaption>
      {children}
    </figure>
  );
}

export interface SheetWarning {
  key: string;
  severity: string;
  message: string;
  cell?: string;
}

/** What a reviewer should know about the calculation. */
export function Notes({
  idPrefix,
  warnings,
}: {
  idPrefix: string;
  warnings: readonly SheetWarning[];
}) {
  if (!warnings.length) return null;
  return (
    <Panel title="Notes">
      <ul className="m-0 list-none divide-y divide-studio-fill p-0">
        {warnings.map((warning) => (
          <li key={warning.key} className="max-w-[90ch] py-2.5">
            <span className="font-semibold text-ink">
              {warning.severity === "defect" ? "Known error. " : "Check. "}
            </span>
            {warning.message}
            {warning.cell ? (
              <span className="ml-2 inline-flex align-middle">
                <Hint
                  inputId={`${idPrefix}-warn-${warning.key}`}
                  spec={{
                    label: "Where this comes from",
                    body: warning.message,
                    cell: warning.cell,
                  }}
                />
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Class names for a table inside a panel. */
export const TABLE = {
  table: "w-full border-collapse text-copy",
  head: "text-small text-ink-muted [&_th]:px-5 [&_th]:py-2 [&_th]:font-medium",
  body: "[&_td]:border-t [&_td]:border-studio-fill [&_td]:px-5 [&_td]:py-2",
  /** The row the table is read for. */
  chosen: "bg-studio-fill font-semibold text-ink",
};
