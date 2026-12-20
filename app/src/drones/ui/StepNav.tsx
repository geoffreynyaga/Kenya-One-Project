import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";

import { setupId } from "../model/equipment";
import { openSteps } from "../model/requirements";
import { useStudy } from "../state/StudyProvider";
import { STEP_GROUPS, STEPS, TOOLS, type Step } from "../steps";
import { RevisionBar } from "./RevisionBar";
import { SaveStatus, UndoButton } from "./SaveStatus";

const ROW =
  "flex w-full items-center justify-between gap-2 rounded-md py-1.5 pr-2.5 text-left no-underline focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink";

function Incomplete() {
  return (
    <>
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
      />
      <span className="sr-only">, incomplete</span>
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
  if (study.draft.choices.equipmentSetup !== setupId(study.draft))
    open.add("equipment");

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
      {step.label}
      {open.has(step.path) ? <Incomplete /> : null}
    </NavLink>
  );

  return (
    <>
      <button
        type="button"
        aria-expanded={menu}
        onClick={() => setMenu(!menu)}
        className="studio-panel flex justify-between px-3.5 py-2.5 font-medium text-ink lg:hidden"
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
                className={`${ROW} pl-2.5 font-semibold text-ink hover:bg-studio-fill`}
              >
                {title}
                {title === expanded ? null : (
                  <span className="flex items-center gap-2 text-small font-normal text-ink-muted">
                    {steps.length}
                    {steps.some((step) => open.has(step.path)) ? (
                      <Incomplete />
                    ) : null}
                  </span>
                )}
              </button>
              {title === expanded
                ? steps.map((step) => link(step, "pl-[18px]"))
                : null}
            </div>
          ))}
        </nav>
        <div className="studio-panel p-1.5">
          <nav aria-label="Study tools">
            {TOOLS.map((step) => link(step, "pl-2.5"))}
          </nav>
          <div className="mx-2.5 mt-1.5 border-t border-rule-hair pb-1 pt-2">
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
