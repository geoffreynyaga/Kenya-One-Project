import { AirframeDimensions } from "./AirframeDimensions";
import { EquipmentView } from "./EquipmentView";
import type { Geometry } from "../model/designFields";
import { AirframeView } from "./AirframeView";
import { DesignFigure } from "./DesignFigure";

export type View = "xray" | "3d" | "plan" | "front";

const VIEWS: { id: View; label: string }[] = [
  { id: "3d", label: "3D" },
  { id: "xray", label: "X-ray" },
  { id: "plan", label: "Plan" },
  { id: "front", label: "Front" },
];

/** Dimensions that make no difference to the plan view. */
const HIDDEN_IN_PLAN = ["dihedral", "thickness", "bodyHeight", "finSpan"];
/** Dimensions that do make a difference to the front view. */
const SHOWN_IN_FRONT =
  /^(dihedral|bodyWidth|bodyHeight|thickness|rootChord|tipChord|breakChord|span|\w+Span)$/;

/** The same view, or the 3D one when `view` cannot show a change to `id`. */
export function viewShowing(id: string, view: View): View {
  if (view === "plan" && HIDDEN_IN_PLAN.includes(id)) return "3d";
  return view === "front" && !SHOWN_IN_FRONT.test(id) ? "3d" : view;
}

/** The aircraft in one of three views, with the buttons to change it. */
export function DesignViews({
  geometry,
  parent,
  view,
  onView,
}: {
  geometry: Geometry;
  parent?: Geometry;
  view: View;
  onView: (view: View) => void;
}) {
  const { thickness } = geometry;
  let figure = (
    <p className="m-0 py-20 text-center text-[14px] text-ink-muted">
      Enter the section thickness to see the aircraft in 3D.
    </p>
  );
  if (view === "xray") figure = <EquipmentView geometry={geometry} />;
  else if (view !== "3d")
    figure = (
      <DesignFigure
        key={view}
        geometry={geometry}
        view={view}
        parent={parent}
      />
    );
  else if (thickness !== null)
    figure = (
      <AirframeView geometry={geometry} thickness={thickness} parent={parent} />
    );
  return (
    <>
      <div
        role="group"
        aria-label="View"
        className="mb-3 flex self-start border border-rule"
      >
        {VIEWS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => onView(id)}
            className="px-4 py-2 font-mono text-note uppercase text-ink-label hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:bg-ink aria-pressed:text-panel"
          >
            {label}
          </button>
        ))}
      </div>
      {view !== "plan" && <AirframeDimensions hasBody={!!geometry.body} />}
      {figure}
    </>
  );
}
