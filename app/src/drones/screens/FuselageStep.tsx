import { useMemo, useState } from "react";

import { BODY_SECTIONS } from "../model/bodySections";
import { designGroups, geometryOf, hasSections } from "../model/designFields";
import { toText } from "../model/fields";
import { bodyVolume, bodyWettedArea } from "../model/geometry";
import { editSection, isShaped, type SectionSize } from "../model/sectionEdits";
import { openStarts } from "../model/starts";
import { useStudy } from "../state/StudyProvider";
import { AirframeView } from "../ui/AirframeView";
import { BodyProfile } from "../ui/BodyProfile";
import { ButtonLink } from "../ui/controls";
import { DesignViews, isSolid, type View } from "../ui/DesignViews";
import { FigureNote } from "../ui/DragPart";
import { FieldGroups } from "../ui/FieldGroups";
import { SectionFigure } from "../ui/SectionFigure";
import { SectionPanel } from "../ui/SectionPanel";
import { PanelSection, StepFrame } from "../ui/StepFrame";
import { Unavailable } from "../ui/Unavailable";
import { ViewBar, ViewChoice } from "../ui/ViewBar";

/** Shows most of the side of a long body, nose to the lower left. */
const BROADSIDE = { yaw: 66, pitch: 24 };

const DRAWINGS = [
  { id: "sections" as const, label: "Cross-sections" },
  { id: "aircraft" as const, label: "Whole aircraft" },
];

export function FuselageStep() {
  const { study, starts, update } = useStudy();
  const { draft } = study;
  const { body } = useMemo(() => geometryOf(draft), [draft]);
  const drawn = useMemo(() => geometryOf(starts.preview), [starts]);
  const [view, setView] = useState<{ name: View }>({ name: "3D" });
  const [show, setShow] = useState<"sections" | "aircraft">("sections");
  const [picked, setPicked] = useState<number>();
  const groups = designGroups(starts.preview).filter(
    ({ title }) => title === "Body"
  );
  const shaped = isShaped(drawn.body) ? drawn.body : null;
  const drafting = Boolean(shaped && show === "sections");
  const index = shaped
    ? Math.min(
        picked ?? shaped.sections.findIndex(({ width }) => width === 1),
        shaped.sections.length - 1
      )
    : 0;
  const bodyOnly = useMemo(
    () => ({ ...drawn, wing: null, surfaces: [] }),
    [drawn]
  );
  const change = (size: Partial<SectionSize>) =>
    shaped &&
    update((current) => ({
      ...current,
      draft: editSection(current.draft, shaped, index, size),
    }));

  if (!groups.length)
    return (
      <StepFrame step="fuselage" title="Fuselage">
        <Unavailable>
          <p className="m-0 mb-4">
            The body is part of the wing in this layout, or no layout is chosen.
          </p>
          <ButtonLink to={`/drones/${study.id}/layout`}>
            Choose a layout
          </ButtonLink>
        </Unavailable>
      </StepFrame>
    );

  return (
    <StepFrame
      step="fuselage"
      title="Fuselage"
      bleed={!drafting && drawn.thickness !== null && isSolid(view.name)}
      summary={[
        {
          label: "Length over diameter",
          value:
            body &&
            toText(body.length / Math.sqrt(body.width * body.height), 1),
        },
        {
          label: "Volume",
          value: body && `${toText(1000 * bodyVolume(body), 1)} L`,
        },
        {
          label: "Wetted area",
          value: body && `${toText(bodyWettedArea(body), 3)} m²`,
        },
      ]}
      rail={<FieldGroups groups={groups} />}
      after={
        hasSections(starts.preview) ? (
          <PanelSection
            title={BODY_SECTIONS.label}
            hint={{ label: BODY_SECTIONS.label, body: BODY_SECTIONS.hint }}
          >
            <SectionPanel body={drawn.body} index={index} onIndex={setPicked} />
          </PanelSection>
        ) : null
      }
    >
      {shaped && drafting ? (
        <>
          <BodyProfile
            body={shaped}
            rootChord={drawn.wing?.stations[0].chord ?? 0}
            index={index}
            onIndex={setPicked}
            onChange={change}
          />
          <FigureNote
            provisional={openStarts(draft, starts, "fuselage").length > 0}
          >
            Drag a round handle to change the shape. Click a line to pick
            another cross-section.
          </FigureNote>
          <div className="grid items-center gap-7 md:grid-cols-2">
            <SectionFigure body={shaped} index={index} onChange={change} />
            <AirframeView
              geometry={bodyOnly}
              thickness={drawn.thickness ?? 0}
              start={BROADSIDE}
            />
          </div>
        </>
      ) : (
        <DesignViews geometry={drawn} view={view} onView={setView} />
      )}
      {shaped ? (
        <ViewBar>
          <ViewChoice
            label="Drawing"
            options={DRAWINGS}
            value={show}
            onChange={setShow}
          />
        </ViewBar>
      ) : null}
    </StepFrame>
  );
}
