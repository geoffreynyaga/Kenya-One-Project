import { useMemo, useState } from "react";

import { designGroups, geometryOf } from "../model/designFields";
import { readChoice, toText } from "../model/fields";
import { LAYOUT } from "../model/layoutFields";
import { hasChanges, revisionLabel, revisionOf } from "../model/revisions";
import { openStarts } from "../model/starts";
import { useStudy } from "../state/StudyProvider";
import { AirframeDimensions } from "../ui/AirframeDimensions";
import { AirfoilPanel } from "../ui/AirfoilPanel";
import { ChordGraph } from "../ui/ChordGraph";
import { CruiseLift, useCruiseLift } from "../ui/CruiseLift";
import { ButtonLink } from "../ui/controls";
import {
  DesignViews,
  isSolid,
  viewShowing,
  type View,
} from "../ui/DesignViews";
import { FigureNote } from "../ui/DragPart";
import { FieldGroups } from "../ui/FieldGroups";
import { MaterialPicker } from "../ui/MaterialPicker";
import { ReferencePicker } from "../ui/ReferencePicker";
import { ResizeWing } from "../ui/ResizeWing";
import { PanelSection, StepFrame } from "../ui/StepFrame";
import { Unavailable } from "../ui/Unavailable";

const shown = (
  value: number | null | undefined,
  decimals: number,
  unit = ""
) =>
  value === null || value === undefined
    ? null
    : `${toText(value, decimals)}${unit}`;

export function DesignStep() {
  const { study, starts } = useStudy();
  const { draft } = study;
  const geometry = useMemo(() => geometryOf(draft), [draft]);
  const drawn = useMemo(() => geometryOf(starts.preview), [starts]);
  const [view, setView] = useState<{ name: View }>({ name: "3D" });
  const parent = hasChanges(study)
    ? revisionOf(study, draft.parent)
    : undefined;
  const ghost = useMemo(
    () => (parent ? geometryOf(parent.draft) : undefined),
    [parent]
  );
  const cruise = useCruiseLift(geometry);
  const chosen = readChoice(draft, LAYOUT);
  const drawable = Boolean(chosen && drawn.wing);
  const provisional = openStarts(draft, starts, "design").length > 0;

  let figure = (
    <Unavailable>
      Enter the wing outline, span, chords and sweep to draw the aircraft.
    </Unavailable>
  );
  if (!chosen)
    figure = (
      <Unavailable>
        <p className="m-0 mb-4">
          The layout decides which surfaces need dimensions.
        </p>
        <ButtonLink to={`/drones/${study.id}/layout`}>
          Choose a layout
        </ButtonLink>
      </Unavailable>
    );
  else if (drawable)
    figure = (
      <>
        <DesignViews
          geometry={drawn}
          parent={ghost}
          view={view}
          onView={setView}
          lift={cruise.curves}
          marks={cruise.marks}
        />
        {isSolid(view.name) ? null : <FigureNote provisional={provisional} />}
      </>
    );

  return (
    <StepFrame
      step="design"
      title="Design"
      bleed={drawable && drawn.thickness !== null && isSolid(view.name)}
      summary={[
        { label: "Wing area", value: shown(geometry.areaM2, 3, " m²") },
        ...(chosen === "canard"
          ? [
              {
                label: "Wing and foreplane area",
                value: shown(geometry.liftingM2, 3, " m²"),
              },
            ]
          : []),
        { label: "Aspect ratio", value: shown(geometry.aspectRatio, 2) },
        { label: "Mean chord", value: shown(geometry.mac?.chord, 3, " m") },
        { label: "Wetted area", value: shown(geometry.wettedM2, 3, " m²") },
      ]}
      rail={
        <>
          <ReferencePicker />
          <MaterialPicker />
          {drawable ? (
            <ResizeWing onResize={() => setView({ name: view.name })} />
          ) : null}
          <FieldGroups
            groups={designGroups(starts.preview).filter(
              ({ title }) => title !== "Body"
            )}
            onEdit={(id) => {
              const name = viewShowing(id, view.name);
              if (name !== view.name) setView({ name });
            }}
          />
        </>
      }
      after={
        drawable ? (
          <>
            {geometry.wing && geometry.areaM2 !== null ? (
              <PanelSection title="Chord along half the span">
                <ChordGraph wing={geometry.wing} areaM2={geometry.areaM2} />
              </PanelSection>
            ) : null}
            <CruiseLift cruise={cruise} />
            <AirfoilPanel geometry={geometry} />
            <PanelSection title="Outside dimensions">
              <AirframeDimensions hasBody={Boolean(drawn.body)} />
            </PanelSection>
            {parent ? (
              <PanelSection>
                <p className="m-0 text-small text-ink-muted">
                  The dashed outline is revision{" "}
                  {revisionLabel(study, parent.id)}.
                </p>
              </PanelSection>
            ) : null}
          </>
        ) : null
      }
    >
      {figure}
    </StepFrame>
  );
}
