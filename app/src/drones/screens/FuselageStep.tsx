import { useMemo, useState } from "react";

import { BODY_SECTIONS } from "../model/bodySections";
import { designGroups, geometryOf, hasSections } from "../model/designFields";
import { toText } from "../model/fields";
import { bodyVolume, bodyWettedArea } from "../model/geometry";
import { useStudy } from "../state/StudyProvider";
import { ButtonLink } from "../ui/controls";
import { DesignViews, isSolid, type View } from "../ui/DesignViews";
import { FieldGroups } from "../ui/FieldGroups";
import { SectionPanel } from "../ui/SectionPanel";
import { PanelSection, StepFrame } from "../ui/StepFrame";
import { Unavailable } from "../ui/Unavailable";

export function FuselageStep() {
  const { study, starts } = useStudy();
  const { draft } = study;
  const { body } = useMemo(() => geometryOf(draft), [draft]);
  const drawn = useMemo(() => geometryOf(starts.preview), [starts]);
  const [view, setView] = useState<{ name: View }>({ name: "3D" });
  const [picked, setPicked] = useState(0);
  const groups = designGroups(starts.preview).filter(
    ({ title }) => title === "Body"
  );
  const last = (drawn.body?.sections?.length ?? 1) - 1;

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
      bleed={drawn.thickness !== null && isSolid(view.name)}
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
            <SectionPanel
              body={drawn.body}
              index={Math.min(picked, last)}
              onIndex={setPicked}
            />
          </PanelSection>
        ) : null
      }
    >
      <DesignViews geometry={drawn} view={view} onView={setView} />
    </StepFrame>
  );
}
