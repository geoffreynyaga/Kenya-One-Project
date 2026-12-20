import { useSearchParams } from "react-router-dom";
import { useMemo, useState } from "react";

import { designGroups, geometryOf } from "../model/designFields";
import { readChoice, toText } from "../model/fields";
import { LAYOUT } from "../model/layoutFields";
import { hasChanges, revisionLabel, revisionOf } from "../model/revisions";
import { openStarts } from "../model/starts";
import { AssemblyRail } from "../ui/AssemblyRail";
import { ReferencePicker } from "../ui/ReferencePicker";
import { useStudy } from "../state/StudyProvider";
import { ButtonLink } from "../ui/controls";
import { DesignViews, viewShowing, type View } from "../ui/DesignViews";
import { FigureNote } from "../ui/DragPart";
import { FieldGroups } from "../ui/FieldGroups";
import { RevisionBar } from "../ui/RevisionBar";
import { SheetFrame, Unavailable } from "../ui/SheetFrame";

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
  const [params] = useSearchParams();
  const [view, setView] = useState<View>(
    params.get("view") === "xray" ? "xray" : "3d"
  );
  const parent = hasChanges(study)
    ? revisionOf(study, draft.parent)
    : undefined;

  let figure = (
    <Unavailable>
      Enter the wing outline, span, chords and sweep to draw the aircraft.
    </Unavailable>
  );
  if (!readChoice(draft, LAYOUT))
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
  else if (drawn.wing)
    figure = (
      <>
        <RevisionBar />
        {view !== "xray" && <ReferencePicker />}
        <DesignViews
          geometry={drawn}
          parent={parent && geometryOf(parent.draft)}
          view={view}
          onView={setView}
        />
        <FigureNote
          provisional={openStarts(draft, starts, "design").length > 0}
        />
        {parent && view !== "xray" ? (
          <p className="m-0 mt-2 text-center text-body text-ink-muted">
            The dashed outline is revision {revisionLabel(study, parent.id)}.
          </p>
        ) : null}
      </>
    );

  return (
    <SheetFrame
      step="design"
      title="Design"
      summary={[
        { label: "Wing area", value: shown(geometry.areaM2, 3, " m²") },
        { label: "Aspect ratio", value: shown(geometry.aspectRatio, 2) },
        { label: "Mean chord", value: shown(geometry.mac?.chord, 3, " m") },
        { label: "Wetted area", value: shown(geometry.wettedM2, 3, " m²") },
      ]}
      rail={
        <>
          {view === "xray" && <AssemblyRail />}
          <FieldGroups
            groups={designGroups(starts.preview)}
            onEdit={(id) => setView(viewShowing(id, view))}
          />
        </>
      }
    >
      <div className="flex flex-col lg:sticky lg:top-[18px]">{figure}</div>
    </SheetFrame>
  );
}
