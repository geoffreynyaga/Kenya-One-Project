import { useEffect, useRef } from "react";
import { NavLink, useLocation } from "react-router-dom";

import { openSteps } from "../model/requirements";
import { useStudy } from "../state/StudyProvider";
import { STEPS } from "../steps";

/** Every step is reachable at any time; a step says what it is missing. */
export function StepNav() {
  const { study } = useStudy();
  const open = openSteps(study.draft);
  const { pathname } = useLocation();
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    const tabs = nav.current;
    const current = tabs?.querySelector<HTMLElement>("[aria-current=page]");
    if (tabs && current)
      tabs.scrollLeft =
        current.offsetLeft - (tabs.clientWidth - current.offsetWidth) / 2;
  }, [pathname]);

  return (
    <nav
      ref={nav}
      aria-label="Study steps"
      className="relative flex flex-none overflow-x-auto border-b border-rule-mid bg-paper px-6"
    >
      {STEPS.map(({ path, label }, index) => (
        <NavLink
          key={path}
          to={`/drones/${study.id}/${path}`}
          className={({ isActive }) =>
            `whitespace-nowrap border-b-2 px-[14px] py-[11px] font-mono text-note uppercase no-underline focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${
              isActive
                ? "border-accent text-ink"
                : "border-transparent text-ink-label hover:text-ink"
            }`
          }
        >
          {String(index + 1).padStart(2, "0")} {label}
          {open.has(path) ? (
            <>
              <span
                aria-hidden="true"
                className="ml-2 inline-block h-[5px] w-[5px] rounded-full bg-accent align-middle"
              />
              <span className="sr-only">, incomplete</span>
            </>
          ) : null}
        </NavLink>
      ))}
    </nav>
  );
}
