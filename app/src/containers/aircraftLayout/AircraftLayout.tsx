import { lazy, Suspense, useContext, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";

import { CHOICE_OPTION, CHOICE_TRACK } from "../../components/choiceOption";
import { QUIET_BUTTON } from "../../components/sheet/quietButton";
import { SheetShell } from "../../components/sheet/SheetFrame";
import { ViewChoice, ViewToggles } from "../../components/scene/ViewControls";
import { MissingList, openFields, PartSection } from "./PartSection";
import type { CameraView, Finish, Section, Skin, View } from "./types";
import { useLayout } from "./useLayout";

const Viewport = lazy(() =>
  import("./Viewport").then((module) => ({ default: module.Viewport }))
);

const CAMERAS: { id: CameraView; label: string }[] = [
  { id: "orbit", label: "3D" },
  { id: "top", label: "Top" },
  { id: "side", label: "Side" },
  { id: "front", label: "Front" },
  { id: "cabin", label: "Cabin" },
];

const SKINS: { id: Skin; label: string }[] = [
  { id: "solid", label: "Solid" },
  { id: "transparent", label: "See-through" },
  { id: "open", label: "Cutaway" },
];

const FINISHES: { id: Finish; label: string }[] = [
  { id: "aluminium", label: "Aluminium" },
  { id: "carbon", label: "Carbon fibre" },
];

const START: View = {
  camera: "orbit",
  skin: "solid",
  dimensions: true,
  discs: true,
  fit: 0,
};

/** What the drawing holds so far, as the title of the sheet. */
function headline(sections: Section[]) {
  const shown = sections.filter(({ ready }) => ready).length;
  if (!shown) return "No parts can be drawn yet";
  return shown === sections.length
    ? "Every part is in the layout"
    : `${shown} of ${sections.length} parts are in the layout`;
}

/** Where to begin while nothing can be drawn. */
function FirstSteps({
  sections,
  onOpen,
}: {
  sections: Section[];
  onOpen: (id: string) => void;
}) {
  const missing = sections.flatMap((section) => section.missing);
  const local = sections.filter((section) => openFields(section).length);
  return (
    <section
      aria-label="Where to begin"
      className="studio-panel pointer-events-auto max-w-[460px] overflow-y-auto px-5 py-[18px]"
    >
      <p className="m-0">
        Each part appears as soon as its own sizes are known. You can start with
        any of them.
      </p>
      {missing.length ? (
        <>
          <h2 className="m-0 mb-2 mt-4 text-[16px] font-semibold text-ink">
            Confirm on other sheets
          </h2>
          <MissingList items={missing} />
        </>
      ) : null}
      {local.length ? (
        <>
          <h2 className="m-0 mb-2 mt-4 text-[16px] font-semibold text-ink">
            Enter on this sheet
          </h2>
          <div className="flex flex-wrap gap-2">
            {local.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                className={QUIET_BUTTON}
                onClick={() => onOpen(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}

function Warnings({ warnings }: { warnings: string[] }) {
  if (!warnings.length) return null;
  return (
    <section className="bg-accent-wash px-5 py-[18px] text-accent-dark">
      <h2 className="m-0 text-[16px] font-semibold">
        {warnings.length === 1
          ? "1 problem in the layout"
          : `${warnings.length} problems in the layout`}
      </h2>
      <ul className="m-0 mt-1.5 flex list-none flex-col gap-1.5 p-0">
        {warnings.map((warning) => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>
    </section>
  );
}

/** The skin finish, which changes the picture and nothing else. */
function FinishChoice({
  finish,
  onChange,
}: {
  finish: Finish | null;
  onChange: (finish: Finish) => void;
}) {
  return (
    <section className="px-5 py-[18px]">
      <h2
        id="layout-finish"
        className="m-0 mb-2 text-[16px] font-semibold text-ink"
      >
        Skin finish
        {finish ? null : (
          <span className="ml-2 text-small font-normal text-ink-muted">
            Not chosen
          </span>
        )}
      </h2>
      <div
        role="group"
        aria-labelledby="layout-finish"
        className={`flex gap-0.5 rounded-md p-0.5 ${CHOICE_TRACK}`}
      >
        {FINISHES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={finish === id}
            onClick={() => onChange(id)}
            className={`min-h-[32px] flex-1 rounded px-2.5 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${CHOICE_OPTION}`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="m-0 mt-2 text-small text-ink-muted">
        Changes how the skin looks. Weight and strength stay the same.
      </p>
    </section>
  );
}

function LayoutSheet({ projectId }: { projectId: string }) {
  const { links } = useContext(SheetShell);
  const { sections, finish, setFinish, warnings, scene } = useLayout(projectId);
  const [view, setView] = useState(START);
  const [selected, setSelected] = useState<string | null>(null);
  const panel = useRef<HTMLElement>(null);
  const empty = !sections.some(({ ready }) => ready);
  const part = sections.find(({ id }) => id === selected);

  // A part picked in the drawing may be out of sight in the panel.
  useEffect(() => {
    const aside = panel.current;
    const row = aside?.querySelector<HTMLElement>(
      `[data-part="${CSS.escape(selected ?? "")}"]`
    );
    if (!aside || !row) return;
    const top = row.offsetTop - aside.scrollTop;
    if (top < 0 || top > aside.clientHeight - 160)
      aside.scrollTop = row.offsetTop;
  }, [selected]);

  const refit = (change: Partial<View> = {}) =>
    setView((now) => ({ ...now, ...change, fit: now.fit + 1 }));

  return (
    <main className="flex min-w-0 flex-1 flex-col gap-3 lg:min-h-0 lg:flex-row">
      <div className="relative flex min-w-0 flex-1 flex-col lg:min-h-0 lg:overflow-hidden">
        <header className="z-10 flex min-h-0 flex-col gap-4 px-1 py-5 lg:pointer-events-none lg:pl-[28px] lg:pr-4">
          <div>
            <h1 className="m-0 text-title text-ink">{headline(sections)}</h1>
            {empty ? null : (
              <p className="m-0 mt-1.5 max-w-[60ch] text-[16px] leading-[1.45] text-ink-body">
                {part?.ready && part.fields.some((field) => field.id === "y")
                  ? "Drag the selected part in Side view or edit its position in the panel."
                  : "Select a part in the drawing or the list to see its sizes and position."}
              </p>
            )}
          </div>
          {empty ? (
            <FirstSteps sections={sections} onOpen={setSelected} />
          ) : null}
        </header>
        <div className="relative h-[56dvh] min-h-[320px] overflow-hidden lg:absolute lg:inset-0 lg:h-auto">
          <Suspense
            fallback={
              <p
                role="status"
                className="absolute inset-0 m-0 grid place-items-center text-ink-muted"
              >
                Loading the drawing
              </p>
            }
          >
            <Viewport
              scene={scene}
              view={view}
              selected={selected}
              onMove={(id, dx, dy) => {
                const section = sections.find((s) => s.id === id);
                for (const field of section?.fields ?? []) {
                  const delta =
                    ({ x: dx, y: dy } as Record<string, number>)[field.id] ?? 0;
                  if (Math.abs(delta) >= 0.0005)
                    field.set((Number(field.value) + delta).toFixed(3));
                }
              }}
              onSelect={setSelected}
            />
          </Suspense>
        </div>
        <div className="z-10 mt-auto shrink-0 pt-3 lg:pointer-events-none lg:[&_a]:pointer-events-auto lg:[&_button]:pointer-events-auto">
          <div className="flex flex-wrap justify-center gap-2">
            {part ? (
              <button
                type="button"
                aria-label={`Clear selection of ${part.label}`}
                onClick={() => setSelected(null)}
                className="studio-panel min-h-[44px] px-4 font-medium text-ink hover:bg-studio-fill focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
              >
                {part.label}
                <span className="ml-2 font-normal text-ink-muted">Clear</span>
              </button>
            ) : null}
            <ViewChoice
              label="View"
              options={CAMERAS}
              value={view.camera}
              onChange={(camera) => refit({ camera })}
            />
            <ViewChoice
              label="Skin"
              options={SKINS}
              value={view.skin}
              onChange={(skin) => setView((now) => ({ ...now, skin }))}
            />
            <ViewToggles
              label="Shown on the drawing"
              options={[
                { id: "dimensions", label: "Dimensions", on: view.dimensions },
                { id: "discs", label: "Propeller discs", on: view.discs },
              ]}
              onChange={(id, on) => setView((now) => ({ ...now, [id]: on }))}
            />
            <button
              type="button"
              onClick={() => refit()}
              className="studio-panel min-h-[44px] px-4 font-medium text-ink hover:bg-studio-fill focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
            >
              Fit to view
            </button>
          </div>
          {links}
        </div>
      </div>
      <aside
        ref={panel}
        aria-label="Parts and finish"
        className="studio-panel relative divide-y divide-studio-fill lg:max-h-full lg:w-[312px] lg:shrink-0 lg:self-start lg:overflow-y-auto"
      >
        <Warnings warnings={warnings} />
        <div className="divide-y divide-studio-fill">
          <h2 className="m-0 px-5 pb-2 pt-4 text-[16px] font-semibold text-ink">
            Parts
          </h2>
          {sections.map((section) => (
            <PartSection
              key={section.id}
              section={section}
              open={section.id === selected}
              onToggle={() =>
                setSelected((now) => (now === section.id ? null : section.id))
              }
            />
          ))}
        </div>
        <FinishChoice finish={finish} onChange={setFinish} />
        <p className="m-0 px-5 py-4 text-small text-ink-muted">
          Contours, seat poses and hardware are illustrative. This drawing does
          not establish airworthiness, strength, usable tank volume or a
          manufacturing fit.
        </p>
      </aside>
    </main>
  );
}

/** The aircraft assembled in 3D from the sizes the other sheets settle. */
export default function AircraftLayout() {
  const { id = "" } = useParams();
  return <LayoutSheet key={id} projectId={id} />;
}
