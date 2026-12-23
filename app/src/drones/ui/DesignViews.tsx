import { useAtomValue } from "jotai";
import { lazy, Suspense, useMemo, useState } from "react";

import type { Geometry } from "../model/designFields";
import { equipment } from "../model/equipment";
import type { Point } from "../model/mesh";
import { roughMasses } from "../model/starts";
import { assemblyAtom } from "../state/studySession";
import { useStudy } from "../state/StudyProvider";
import { AirframeView } from "./AirframeView";
import type { LiftCurve } from "./AircraftScene";
import { DesignFigure } from "./DesignFigure";
import { Unavailable } from "./Unavailable";
import { ViewBar, ViewChoice, ViewToggles } from "./ViewBar";

const AircraftScene = lazy(() => import("./AircraftScene"));

export type View = "3D" | "Top" | "Side" | "Front";

const VIEWS = (["3D", "Top", "Side", "Front"] as const).map((id) => ({
  id,
  label: id,
}));

/** Dimensions that make no difference to the view from the top. */
const HIDDEN_FROM_TOP = ["dihedral", "thickness", "bodyHeight", "finSpan"];
/** Dimensions that do make a difference to the front view. */
const SHOWN_IN_FRONT =
  /^(dihedral|bodyWidth|bodyHeight|thickness|rootChord|tipChord|breakChord|span|\w+Span)$/;

/** The same view, or the 3D one when `view` cannot show a change to `id`. */
export function viewShowing(id: string, view: View): View {
  if (view === "Top" && HIDDEN_FROM_TOP.includes(id)) return "3D";
  return view === "Front" && !SHOWN_IN_FRONT.test(id) ? "3D" : view;
}

/** Views drawn as a solid, which fill the window. */
export const isSolid = (view: View) => view === "3D" || view === "Side";

/** The aircraft in one of four views, with the buttons to change it. */
export function DesignViews({
  geometry,
  parent,
  view,
  onView,
  lift,
  marks,
}: {
  geometry: Geometry;
  parent?: Geometry;
  /** Lift in cruise, once the entries it needs are settled. */
  lift?: LiftCurve[] | null;
  marks?: { at: Point; text: string }[];
  view: { name: View };
  onView: (view: { name: View }) => void;
}) {
  const { study, starts } = useStudy();
  const result = useAtomValue(assemblyAtom);
  const [dimensions, setDimensions] = useState(true);
  const [propellers, setPropellers] = useState(true);
  const [lifting, setLifting] = useState(true);
  const motors = useMemo(
    () =>
      equipment(
        study.draft,
        geometry,
        result.status === "ok" ? result : null,
        false,
        starts.preview,
        roughMasses(starts)
      ).filter(({ kind }) => kind === "motor" || kind === "lift"),
    [study.draft, geometry, result, starts]
  );
  const { thickness } = geometry;
  const solid = isSolid(view.name);

  let figure = (
    <Unavailable>
      Enter the section thickness to see the aircraft in 3D.
    </Unavailable>
  );
  if (view.name === "Top" || view.name === "Front")
    figure = (
      <DesignFigure
        key={view.name}
        geometry={geometry}
        view={view.name === "Top" ? "plan" : "front"}
        parent={parent}
      />
    );
  else if (thickness !== null)
    figure = (
      <Suspense fallback={null}>
        <AircraftScene
          fixed
          skin="solid"
          material={study.draft.choices.material}
          lift={lifting && lift ? lift : undefined}
          marks={lifting ? marks : undefined}
          geometry={geometry}
          parent={parent}
          parts={motors}
          view={view}
          dimensions={dimensions}
          propellers={propellers}
          fallback={
            <div className="px-4 pt-6 lg:pl-[244px] lg:pr-[340px]">
              <AirframeView
                geometry={geometry}
                thickness={thickness}
                parent={parent}
              />
            </div>
          }
        />
      </Suspense>
    );
  return (
    <>
      {figure}
      <ViewBar>
        <ViewChoice
          label="View"
          options={VIEWS}
          value={view.name}
          onChange={(name) => onView({ name })}
        />
        {solid ? (
          <ViewToggles
            label="Shown on the drawing"
            options={[
              { id: "dimensions", label: "Dimensions", on: dimensions },
              { id: "propellers", label: "Propellers", on: propellers },
              ...(lift || marks?.length
                ? [{ id: "lift" as const, label: "Lift", on: lifting }]
                : []),
            ]}
            onChange={(id, on) =>
              ({
                dimensions: setDimensions,
                propellers: setPropellers,
                lift: setLifting,
              })[id](on)
            }
          />
        ) : null}
      </ViewBar>
    </>
  );
}
