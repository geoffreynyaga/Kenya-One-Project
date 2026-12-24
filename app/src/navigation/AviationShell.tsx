import { useAtomValue } from "jotai";
import { useMemo, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useParams } from "react-router-dom";

import OstrichBrand from "../components/OstrichBrand";
import { SheetShell } from "../components/sheet/SheetFrame";
import {
  aircraftTypeAtom,
  committedStagesAtom,
  projectNameAtom,
} from "../domain/atoms";
import { AIRCRAFT_TYPE_CATALOG } from "../data/aircraftTypes";
import { aircraftTypeLabel } from "../domain/projects";
import { GROUPS, sheetPath, SHEETS, type Sheet } from "./sheets";

const ROW =
  "flex min-h-[34px] w-full items-center justify-between gap-2 rounded-md pr-3 text-left no-underline focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink";

const STEP =
  "studio-panel flex min-h-[44px] items-center whitespace-nowrap px-4 font-medium text-ink no-underline hover:bg-studio-fill focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink";

/** Marks a sheet, or a closed group, that later sheets still wait on. */
function Dot() {
  return (
    <>
      <span
        aria-hidden="true"
        className="h-2 w-2 shrink-0 rounded-full bg-attention ring-1 ring-attention-line"
      />
      <span className="sr-only">, not confirmed</span>
    </>
  );
}

/** Every sheet, reachable at any time, with one group open at once. */
function SheetNav({ base, path }: { base: string; path: string }) {
  const committed = useAtomValue(committedStagesAtom);
  const [menu, setMenu] = useState(false);
  const [chosen, setChosen] = useState<{ path: string; label: string }>();
  const waits = ({ confirms }: Sheet) =>
    confirms !== undefined && !committed[confirms];
  const current = GROUPS.find(({ sheets }) =>
    sheets.some((sheet) => sheet.path === path)
  );
  const expanded = chosen?.path === path ? chosen.label : current?.label;

  return (
    <>
      <button
        type="button"
        aria-expanded={menu}
        onClick={() => setMenu(!menu)}
        className="studio-panel flex min-h-[44px] items-center justify-between px-3.5 font-medium text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink lg:hidden"
      >
        {SHEETS.find((sheet) => sheet.path === path)?.label ?? "Sheets"}
        <span className="font-normal text-ink-muted">
          {menu ? "Close" : "All sheets"}
        </span>
      </button>
      <div
        className={`flex min-h-0 flex-col gap-2 overflow-y-auto ${
          menu ? "" : "max-lg:hidden"
        }`}
      >
        <nav aria-label="Sheets" className="studio-panel p-1.5">
          {GROUPS.map(({ label, sheets }) => (
            <div key={label}>
              <button
                type="button"
                aria-expanded={label === expanded}
                onClick={() =>
                  setChosen({ path, label: label === expanded ? "" : label })
                }
                className={`${ROW} pl-3 font-semibold text-ink hover:bg-studio-fill`}
              >
                {label}
                {label !== expanded && sheets.some(waits) ? <Dot /> : null}
              </button>
              {label === expanded
                ? sheets.map((sheet) => (
                    <NavLink
                      key={sheet.path}
                      to={`${base}/${sheet.path}`}
                      onClick={() => setMenu(false)}
                      className={({ isActive }) =>
                        `${ROW} pl-[22px] ${
                          isActive
                            ? "bg-ink font-medium text-white"
                            : "text-ink-body hover:bg-studio-fill"
                        }`
                      }
                    >
                      {sheet.label}
                      {waits(sheet) ? <Dot /> : null}
                    </NavLink>
                  ))
                : null}
            </div>
          ))}
        </nav>
        <p className="studio-panel m-0 px-[18px] py-3 text-small text-ink-muted">
          Saved in this browser
        </p>
      </div>
    </>
  );
}

/** The window every aviation sheet opens in. */
export default function AviationShell({ children }: { children: ReactNode }) {
  const { id } = useParams();
  const { pathname } = useLocation();
  const name = useAtomValue(projectNameAtom);
  const aircraftType = useAtomValue(aircraftTypeAtom);
  const base = `/projects/${id}`;
  const path = sheetPath(pathname);
  const at = SHEETS.findIndex((sheet) => sheet.path === path);
  const previous = SHEETS[at - 1];
  const next = at < 0 ? undefined : SHEETS[at + 1];

  const shell = useMemo(
    () => ({
      href: (to: string) => `${base}/${to}`,
      links: (
        <nav
          aria-label="Previous and next sheet"
          className="mt-auto flex justify-center gap-2 pt-2"
        >
          {previous ? (
            <Link className={STEP} to={`${base}/${previous.path}`}>
              ← {previous.label}
            </Link>
          ) : null}
          {next ? (
            <Link className={STEP} to={`${base}/${next.path}`}>
              {next.label} →
            </Link>
          ) : null}
        </nav>
      ),
    }),
    [base, next, previous]
  );

  return (
    <SheetShell.Provider value={shell}>
      <div className="studio flex min-h-dvh flex-1 flex-col gap-2 p-3 lg:h-dvh lg:min-h-0 lg:flex-none lg:flex-row lg:gap-0 lg:overflow-hidden">
        <div className="flex flex-col gap-2 lg:w-[212px] lg:shrink-0">
          <header className="flex gap-2">
            <Link
              to="/projects"
              aria-label="All projects"
              className="studio-panel grid h-[46px] w-[46px] shrink-0 place-items-center hover:bg-studio-fill focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
            >
              <OstrichBrand markOnly />
            </Link>
            <div className="studio-panel min-w-0 flex-1 px-3 py-[5px] leading-[1.3]">
              <div className="truncate font-semibold text-ink">
                {name || "Untitled project"}
              </div>
              <div className="truncate text-small text-ink-muted">
                {AIRCRAFT_TYPE_CATALOG.find(
                  ({ value }) => value === aircraftType
                )?.label ?? aircraftTypeLabel(aircraftType)}
              </div>
            </div>
          </header>
          <SheetNav base={base} path={path} />
        </div>
        {children}
      </div>
    </SheetShell.Provider>
  );
}
