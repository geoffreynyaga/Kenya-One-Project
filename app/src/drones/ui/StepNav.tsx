import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";

import { setupId } from "../model/equipment";
import { openSteps, type Attention } from "../model/requirements";
import { useStudy } from "../state/StudyProvider";
import { STEP_GROUPS, STEPS, TOOLS, type Step } from "../steps";
import { RevisionBar } from "./RevisionBar";
import { SaveStatus, UndoButton } from "./SaveStatus";

const ROW =
  "flex min-h-[34px] w-full items-center justify-between gap-2 rounded-md pr-3 text-left no-underline focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink";

const PILL = "rounded-[10px] px-2 text-small font-semibold";

/** How much one step needs: red for problems, yellow for entries. */
function Count({ of, active }: { of?: Attention; active: boolean }) {
  if (!of) return null;
  const { problems, waiting } = of;
  if (problems)
    return (
      <span className={`${PILL} bg-accent-wash text-accent-dark`}>
        <span aria-hidden="true">{problems}</span>
      <span className="sr-only">{`, ${problems} to fix`}</span>
      </span>
    );
  return (
    <span
      className={`${PILL} text-ink ${active ? "bg-attention" : "bg-attention-wash"}`}
    >
      <span aria-hidden="true">{waiting}</span>
      <span className="sr-only">{`, ${waiting} to settle`}</span>
    </span>
  );
}

/** Marks a closed group with something to settle inside. */
function Dot({ problem }: { problem: boolean }) {
  return (
    <>
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full ring-1 ${
          problem
            ? "bg-accent ring-accent-dark"
            : "bg-attention ring-attention-line"
        }`}
      />
      <span className="sr-only">
        {problem ? ", has problems" : ", has entries to settle"}
      </span>
    </>
  );
}

/**
 * Every step is reachable at any time; a step says what it is missing. One
 * group of steps is open at a time, starting with the group in use.
 */
export function StepNav() {
  const { study } = useStudy();
  const { pathname } = useLocation();
  const path = pathname.split("/")[3] ?? "";
  const [menu, setMenu] = useState(false);
  const [chosen, setChosen] = useState<{ path: string; title: string }>();

  const open = openSteps(study.draft);
  if (study.draft.choices.equipmentSetup !== setupId(study.draft)) {
    const at = open.get("equipment") ?? { waiting: 0, problems: 0 };
    open.set("equipment", { ...at, waiting: at.waiting + 1 });
  }

  const current = STEP_GROUPS.find(({ steps }) =>
    steps.some((step) => step.path === path)
  );
  const expanded = chosen?.path === path ? chosen.title : current?.title;
  const here = [...STEPS, ...TOOLS].find((step) => step.path === path);

  const link = (step: Step, indent: string) => (
    <NavLink
      key={step.path}
      to={`/drones/${study.id}/${step.path}`}
      onClick={() => setMenu(false)}
      className={({ isActive }) =>
        `${ROW} ${indent} ${
          isActive
            ? "bg-ink font-medium text-white"
            : "text-ink-body hover:bg-studio-fill"
        }`
      }
    >
      {({ isActive }) => (
        <>
          {step.label}
          <Count of={open.get(step.path)} active={isActive} />
        </>
      )}
    </NavLink>
  );

  return (
    <>
      <button
        type="button"
        aria-expanded={menu}
        onClick={() => setMenu(!menu)}
        className="studio-panel flex min-h-[44px] items-center justify-between px-3.5 font-medium text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink lg:hidden"
      >
        {here?.label ?? "Steps"}
        <span className="font-normal text-ink-muted">
          {menu ? "Close" : "All steps"}
        </span>
      </button>
      <div
        className={`flex min-h-0 flex-col gap-2 overflow-y-auto ${
          menu ? "" : "max-lg:hidden"
        }`}
      >
        <nav aria-label="Study steps" className="studio-panel p-1.5">
          {STEP_GROUPS.map(({ title, steps }) => (
            <div key={title}>
              <button
                type="button"
                aria-expanded={title === expanded}
                onClick={() =>
                  setChosen({ path, title: title === expanded ? "" : title })
                }
                className={`${ROW} pl-3 font-semibold text-ink hover:bg-studio-fill`}
              >
                {title}
                {title !== expanded &&
                steps.some((step) => open.has(step.path)) ? (
                  <Dot
                    problem={steps.some(({ path: at }) => open.get(at)?.problems)}
                  />
                ) : null}
              </button>
              {title === expanded
                ? steps.map((step) => link(step, "pl-[22px]"))
                : null}
            </div>
          ))}
        </nav>
        <div className="studio-panel p-1.5">
          <nav aria-label="Study tools">
            {TOOLS.map((step) => link(step, "pl-3"))}
          </nav>
          <div className="mx-3 mt-1.5 border-t border-studio-fill pb-2 pt-2.5">
            <RevisionBar />
            <div className="mt-2 flex items-center justify-between text-small text-ink-muted">
              <SaveStatus />
              <UndoButton />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
