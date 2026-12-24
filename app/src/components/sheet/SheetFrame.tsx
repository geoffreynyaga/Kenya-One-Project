import { createContext, useContext, type ReactNode } from "react";

import { Hint, type HintSpec } from "./Hint";
import { listOf } from "./listOf";

/** What the shell around the sheets lends them. Absent when one stands alone. */
export const SheetShell = createContext<{
  /** The sheets before and after this one. */
  links?: ReactNode;
  /** Turns a sheet's path into an address inside the open project. */
  href?: (path: string) => string;
}>({});

export interface SheetResult {
  label: string;
  /** Null while it cannot be calculated. */
  value: string | null;
  /** Past a limit. */
  over?: boolean;
  hint?: Omit<HintSpec, "label">;
}

export interface SheetEstimate {
  label: string;
  confirm: () => void;
}

const YELLOW_BUTTON =
  "mt-3.5 min-h-[40px] rounded-md bg-attention px-4 text-copy font-semibold text-ink hover:bg-attention-hover active:bg-attention focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:bg-studio-fill disabled:text-ink-muted";

/** Something waiting on the person, with the one yellow button of the screen. */
export function Attention({
  title,
  children,
  action,
  onAction,
}: {
  title: string;
  children?: ReactNode;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <section className="bg-attention-wash px-5 pb-5 pt-[18px] text-ink-body">
      <h2 className="m-0 text-lead font-semibold text-ink">{title}</h2>
      {children ? <p className="m-0 mt-1">{children}</p> : null}
      {action ? (
        <button type="button" className={YELLOW_BUTTON} onClick={onAction}>
          {action}
        </button>
      ) : null}
    </section>
  );
}

/**
 * One sheet: the drawing, chart or tables in the centre, and a panel on the
 * right with what needs attention, then the results, then the entries.
 */
export function SheetFrame({
  title,
  note,
  attention,
  estimates = [],
  results,
  beforeEntries,
  entries,
  children,
}: {
  /** What the result means, or the sheet's name before there is one. */
  title: string;
  /** One sentence under the title. */
  note?: ReactNode;
  /** Decisions and problems, ahead of the results. */
  attention?: ReactNode;
  /** Values on this sheet that stand in until someone confirms them. */
  estimates?: SheetEstimate[];
  results: SheetResult[];
  /** Results that need more than one line each. */
  beforeEntries?: ReactNode;
  entries?: ReactNode;
  children: ReactNode;
}) {
  const { links } = useContext(SheetShell);
  const known = results.filter(({ value }) => value !== null);
  const held = results
    .filter(({ value }) => value === null)
    .map(({ label }) => label);
  const count = estimates.length;

  return (
    <main className="flex min-w-0 flex-1 flex-col gap-3 lg:min-h-0 lg:flex-row">
      <div
        aria-live="polite"
        className="flex min-w-0 flex-1 flex-col gap-6 px-1 py-5 lg:overflow-y-auto lg:pb-3 lg:pl-[28px] lg:pr-4"
      >
        <header>
          <h1 className="m-0 text-title text-ink">{title}</h1>
          {note ? (
            <p className="m-0 mt-1.5 max-w-[80ch] text-[16px] leading-[1.45] text-ink-body">
              {note}
            </p>
          ) : null}
        </header>
        {children}
        {links}
      </div>
      <aside
        aria-label="Results and entries"
        className="studio-panel divide-y divide-studio-fill lg:max-h-full lg:w-[312px] lg:shrink-0 lg:self-start lg:overflow-y-auto"
      >
        {attention}
        {count ? (
          <Attention
            title={`${count} estimate${count === 1 ? "" : "s"} to confirm`}
            action={count === 1 ? "Confirm this estimate" : `Confirm all ${count}`}
            onAction={() => estimates.forEach(({ confirm }) => confirm())}
          >
            {held.length
              ? `${listOf(held)} ${held.length === 1 ? "needs" : "need"} ${
                  count === 1 ? "this" : "these"
                } first.`
              : null}
          </Attention>
        ) : null}
        {held.length && !count ? (
          <p className="m-0 px-5 py-[18px]">
            {listOf(held)} {held.length === 1 ? "is" : "are"} not available yet.
          </p>
        ) : null}
        {known.length ? (
          <dl className="m-0 flex flex-col gap-1.5 px-5 py-[18px]">
            {known.map(({ label, value, over, hint }) => (
              <div
                key={label}
                className="flex items-baseline justify-between gap-3"
              >
                <dt className="flex items-center gap-2 text-ink-muted">
                  {label}
                  {hint ? (
                    <Hint
                      inputId={`result-${label.replace(/\W+/g, "-")}`}
                      spec={{ ...hint, label }}
                    />
                  ) : null}
                </dt>
                <dd
                  className={`m-0 text-right font-semibold ${
                    over ? "text-accent-dark" : "text-ink"
                  } ${
                    // A sentence in place of a figure reads at text size.
                    value && value.length > 14 ? "text-copy" : "text-stat"
                  }`}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        {beforeEntries}
        {entries ? (
          <form
            aria-label="Entries"
            onSubmit={(event) => event.preventDefault()}
            className="pb-3 pt-1"
          >
            {entries}
          </form>
        ) : null}
      </aside>
    </main>
  );
}
