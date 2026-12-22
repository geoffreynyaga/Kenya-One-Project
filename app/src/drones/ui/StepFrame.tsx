import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";

import { Hint, type HintSpec } from "../../components/sheet/Hint";
import { readChoice } from "../model/fields";
import { PROFILE } from "../model/missionFields";
import { useStudy } from "../state/StudyProvider";
import { STEPS } from "../steps";
import { ConfirmStarts } from "./Estimate";
import { ViewBarSlot } from "./ViewBar";

const LINK =
  "studio-panel flex items-center whitespace-nowrap px-4 py-[11px] no-underline hover:bg-studio-fill focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink";

/** The steps either side of `step`, with its view options between them. */
function BottomBar({
  step,
  onSlot,
  wide,
}: {
  step: string;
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

  // On a phone the options sit under the drawing and the links stay in reach at
  // the foot of the window, so each wrapper gives way to its contents there.
  return (
    <div
      className={`max-lg:contents lg:pointer-events-none lg:absolute lg:bottom-0 lg:left-[220px] lg:z-10 lg:flex lg:flex-wrap lg:items-center lg:justify-center lg:gap-2 lg:px-3 lg:pb-4 ${
        wide ? "lg:right-0" : "lg:right-[316px]"
      }`}
    >
      <div
        ref={onSlot}
        className="flex flex-wrap justify-center gap-2 empty:hidden max-lg:px-3 max-lg:py-3 lg:order-2 lg:max-xl:order-first lg:max-xl:basis-full lg:[&>*]:pointer-events-auto"
      />
      <div className="max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:order-last max-lg:flex max-lg:justify-center max-lg:gap-2 max-lg:py-3 lg:contents lg:[&>*]:pointer-events-auto">
        {previous ? (
          <Link
            className={`${LINK} lg:order-1`}
            to={`/drones/${study.id}/${previous.path}`}
          >
            ← {previous.label}
          </Link>
        ) : null}
        {next ? (
          <Link
            className={`${LINK} font-medium text-ink lg:order-3`}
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
    <section className="px-[18px] py-4">
      {title ? (
        <div className="mb-2 flex items-center gap-2">
          <h2 className="m-0 text-copy font-semibold text-ink">{title}</h2>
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
  alerts,
  summary = [],
  rail,
  after,
  bleed = false,
  children,
}: {
  step: string;
  title: string;
  /** Problems to settle, at the top of the panel. */
  alerts?: ReactNode;
  /** The figures this step leads with. Null reads as not available. */
  summary?: { label: string; value: string | null }[];
  /** What the person can change. */
  rail?: ReactNode;
  /** Sections under the entries. */
  after?: ReactNode;
  /** The drawing runs behind the panels to the edges of the window. */
  bleed?: boolean;
  children: ReactNode;
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const wide = !(alerts || summary.length || rail || after);

  return (
    <ViewBarSlot.Provider value={slot}>
      <main className="flex flex-1 flex-col lg:static">
        <h1 className="sr-only">{title}</h1>
        {bleed ? (
          <div className="relative h-[58dvh] min-h-[320px] overflow-hidden lg:absolute lg:inset-0 lg:h-auto">
            {children}
          </div>
        ) : (
          <div
            className={`flex flex-col px-4 py-5 lg:absolute lg:inset-0 lg:overflow-y-auto lg:pb-24 lg:pl-[244px] lg:pt-6 ${
              wide ? "lg:pr-6" : "lg:pr-[340px]"
            }`}
          >
            <div className="m-auto flex w-full max-w-[1200px] flex-col gap-7">
              {children}
            </div>
          </div>
        )}
        <BottomBar step={step} onSlot={setSlot} wide={wide} />
        {wide ? null : (
          <aside
            aria-label="Results and entries"
            className="studio-panel z-10 mx-3 divide-y divide-rule-hair lg:absolute lg:right-3 lg:top-3 lg:mx-0 lg:max-h-[calc(100%-24px)] lg:w-[304px] lg:overflow-y-auto"
          >
            {alerts}
            <ConfirmStarts step={step} />
            {summary.length ? (
              <dl className="m-0 px-[18px] py-3">
                {summary.map(({ label, value }) => (
                  <div
                    key={label}
                    className="flex items-baseline justify-between gap-3 py-1"
                  >
                    <dt>{label}</dt>
                    <dd
                      className={`m-0 text-right font-semibold text-ink ${
                        // A sentence in place of a figure reads at text size.
                        value && value.length > 14 ? "text-copy" : "text-lead"
                      }`}
                    >
                      {value ?? "—"}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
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
