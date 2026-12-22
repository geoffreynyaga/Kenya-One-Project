import type { ReactNode } from "react";

import { ConfirmStarts } from "./Estimate";
import { StepFooter } from "./StepFrame";

/** A step with its entries in a rail and what they mean drawn beside them. */
export function SheetFrame({
  step,
  title,
  summary,
  rail,
  children,
}: {
  step: string;
  title: string;
  /** The figures this step leads with. Null reads as not available. */
  summary: { label: string; value: string | null }[];
  rail: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="flex flex-1 flex-col">
      <dl className="m-0 grid flex-none grid-cols-2 gap-px sm:grid-flow-col sm:auto-cols-fr sm:grid-cols-none border-b border-rule-mid bg-rule-cell">
        {summary.map(({ label, value }, index) => (
          <div
            key={label}
            className={`min-w-0 bg-paper px-[18px] py-[11px] font-mono max-sm:last:odd:col-span-2 ${
              index === 0 ? "shadow-edited" : ""
            }`}
          >
            <dt className="mb-[7px] text-label uppercase tracking-tab text-ink-label">
              {label}
            </dt>
            <dd className="m-0 text-readout font-medium text-ink">
              {value ?? "—"}
            </dd>
          </div>
        ))}
      </dl>
      <div className="grid flex-1 lg:grid-cols-[320px_minmax(0,1fr)]">
        <form
          aria-label="Entries"
          onSubmit={(event) => event.preventDefault()}
          className="bg-panel pb-5 pt-2 max-lg:order-2 max-lg:border-t lg:border-r border-rule-mid"
        >
          <ConfirmStarts step={step} />
          {rail}
        </form>
        <div className="flex min-w-0 flex-col px-5 py-[18px] sm:px-[22px]">
          <h1 className="sr-only">{title}</h1>
          {children}
        </div>
      </div>
      <StepFooter step={step} />
    </main>
  );
}

/** Stands in for a figure whose inputs are not resolved. */
export function Unavailable({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="flex min-h-[min(420px,60vh)] items-center justify-center bg-panel px-8 text-center text-[14px] leading-[1.6] text-ink-muted"
    >
      <div className="max-w-[52ch]">{children}</div>
    </div>
  );
}
