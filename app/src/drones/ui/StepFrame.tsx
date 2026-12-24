import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";

import { Hint, type HintSpec } from "../../components/sheet/Hint";
import { readChoice } from "../model/fields";
import { PROFILE } from "../model/missionFields";
import { useStudy } from "../state/StudyProvider";
import { openSteps } from "../model/requirements";
import { STEPS } from "../steps";
import { ConfirmStarts, listOf } from "./Estimate";
import { ViewBarSlot } from "./ViewBar";

const LINK =
  "studio-panel flex min-h-[44px] items-center whitespace-nowrap px-4 font-medium no-underline hover:bg-studio-fill focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink";

/** The steps either side of `step`, with its view options between them. */
function BottomBar({
  step,
  onSlot,
  wide,
  stacked,
}: {
  step: string;
  stacked: boolean;
  onSlot: (element: HTMLElement | null) => void;
  wide: boolean;
}) {
  const { study } = useStudy();
  // A local flight has no route legs. Keep the Range step available to experts.
  const local = readChoice(study.draft, PROFILE) === "overhead";
  const route =
    local && step !== "range"
      ? STEPS.filter(({ path }) => path !== "range")
      : STEPS;
  const index = route.findIndex(({ path }) => path === step);
  const previous = index > 0 ? route[index - 1] : undefined;
  const next = index < 0 ? undefined : route[index + 1];

  // On a phone the options sit under the drawing and the links follow the
  // entries, so each wrapper gives way to its contents there.
  return (
    <div
      className={`max-lg:contents lg:pointer-events-none lg:absolute lg:bottom-0 lg:left-[236px] lg:z-10 lg:flex lg:flex-wrap lg:items-center lg:justify-center lg:gap-2 lg:px-3 lg:pb-4 ${
        wide ? "lg:right-0" : "lg:right-[336px]"
      }`}
    >
      <div
        ref={onSlot}
        className={`flex flex-wrap justify-center gap-2 empty:hidden max-lg:px-3 max-lg:py-3 lg:[&>*]:pointer-events-auto ${
          stacked
            ? "lg:order-first lg:basis-full"
            : "lg:order-2 lg:max-xl:order-first lg:max-xl:basis-full"
        }`}
      />
      <div className="max-lg:order-last max-lg:flex max-lg:justify-center max-lg:gap-2 max-lg:py-3 lg:contents lg:[&>*]:pointer-events-auto">
        {previous ? (
          <Link
            className={`${LINK} text-ink-body lg:order-1`}
            to={`/drones/${study.id}/${previous.path}`}
          >
            ← {previous.label}
          </Link>
        ) : null}
        {next ? (
          <Link
            className={`${LINK} text-ink lg:order-3`}
            to={`/drones/${study.id}/${next.path}`}
          >
            {next.label} →
          </Link>
        ) : null}
      </div>
    </div>
  );
}

/** One titled part of the panel on the right. */
export function PanelSection({
  title,
  hint,
  children,
}: {
  title?: string;
  hint?: HintSpec;
  children: ReactNode;
}) {
  return (
    <section className="px-5 py-[18px]">
      {title ? (
        <div className="mb-2 flex items-center gap-2">
          <h2 className="m-0 text-[16px] font-semibold text-ink">{title}</h2>
          {hint ? (
            <Hint inputId={`${title.replace(/\W+/g, "-")}-section`} spec={hint} />
          ) : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/**
 * A step: its drawing across the window, and one panel on the right with what
 * needs attention, then results, then entries, then graphs.
 */
export function StepFrame({
  step,
  title,
  note,
  alerts,
  summary = [],
  beforeRail,
  rail,
  after,
  bleed = false,
  stacked = false,
  children,
}: {
  step: string;
  /** What the result means, or the step's name before there is one. */
  title: string;
  /** One sentence under the title. */
  note?: ReactNode;
  /** Problems to settle, at the top of the panel. */
  alerts?: ReactNode;
  /** The figures this step leads with. Null ones are named as waiting. */
  summary?: { label: string; value: string | null; over?: boolean }[];
  /** Results that need more than one line each. */
  beforeRail?: ReactNode;
  /** What the person can change. */
  rail?: ReactNode;
  /** Sections under the entries. */
  after?: ReactNode;
  /** The drawing runs behind the panels to the edges of the window. */
  bleed?: boolean;
  /** Puts long view options on their own line, above the links. */
  stacked?: boolean;
  children: ReactNode;
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const { study } = useStudy();
  const wide = !(alerts || summary.length || rail || after);
  const known = summary.filter(({ value }) => value !== null);
  const held = summary
    .filter(({ value }) => value === null)
    .map(({ label }) => label);
  const waits = Boolean(openSteps(study.draft).get(step)?.waiting);

  return (
    <ViewBarSlot.Provider value={slot}>
      <main className="flex flex-1 flex-col lg:static">
        {bleed ? <h1 className="sr-only">{title}</h1> : null}
        {bleed ? (
          <div className="relative h-[58dvh] min-h-[320px] overflow-hidden lg:absolute lg:inset-0 lg:h-auto">
            {children}
          </div>
        ) : (
          <div
            className={`flex flex-col px-4 py-5 lg:absolute lg:inset-0 lg:overflow-y-auto lg:pb-24 lg:pl-[252px] lg:pt-8 ${
              wide ? "lg:pr-6" : "lg:pr-[352px]"
            }`}
          >
            <div className="flex w-full max-w-[1200px] flex-col gap-6">
              <header>
                <h1 className="m-0 text-title text-ink">{title}</h1>
                {note ? (
                  <p className="m-0 mt-1.5 max-w-[80ch] text-[16px] leading-[1.45] text-ink-body">
                    {note}
                  </p>
                ) : null}
              </header>
              {children}
            </div>
          </div>
        )}
        <BottomBar step={step} onSlot={setSlot} wide={wide} stacked={stacked} />
        {wide ? null : (
          <aside
            aria-label="Results and entries"
            className="studio-panel z-10 mx-3 divide-y divide-studio-fill lg:absolute lg:right-3 lg:top-3 lg:mx-0 lg:max-h-[calc(100%-24px)] lg:w-[312px] lg:overflow-y-auto"
          >
            {alerts}
            <ConfirmStarts step={step} results={held} />
            {held.length && !waits ? (
              <p className="m-0 px-5 py-[18px] text-ink-body">
                {listOf(held)} {held.length === 1 ? "is" : "are"} not available
                yet.
              </p>
            ) : null}
            {known.length ? (
              <dl className="m-0 flex flex-col gap-1.5 px-5 py-[18px]">
                {known.map(({ label, value, over }) => (
                  <div
                    key={label}
                    className="flex items-baseline justify-between gap-3"
                  >
                    <dt className="text-ink-muted">{label}</dt>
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
            {beforeRail}
            {rail ? (
              <form
                aria-label="Entries"
                onSubmit={(event) => event.preventDefault()}
                className="py-2"
              >
                {rail}
              </form>
            ) : null}
            {after}
          </aside>
        )}
      </main>
    </ViewBarSlot.Provider>
  );
}
