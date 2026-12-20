import { Link } from "react-router-dom";

import { HEADWIND, RESERVE_SHARE } from "../model/energyFields";
import { phasesOf, PROFILE, ROLE } from "../model/missionFields";
import { useStudy } from "../state/StudyProvider";
import { BriefEditor } from "../ui/BriefEditor";
import { ChoiceCards } from "../ui/ChoiceCards";
import { EntryRow } from "../ui/EntryRow";
import { FlightProfileDrawing } from "../ui/FlightProfileDrawing";
import { PhaseStrip } from "../ui/PhaseStrip";
import { PanelSection, StepFrame } from "../ui/StepFrame";

export function MissionStep() {
  const { study } = useStudy();
  return (
    <StepFrame
      step="mission"
      title="Mission"
      rail={
        <>
          <EntryRow field={HEADWIND} />
          <EntryRow field={RESERVE_SHARE} />
        </>
      }
      after={
        <>
          {phasesOf(study.draft).length ? (
            <PanelSection title="Flight phases">
              <PhaseStrip />
            </PanelSection>
          ) : null}
          <PanelSection>
            <Link to={`/drones/${study.id}/layout`} className="text-ink">
              Choose a layout directly →
            </Link>
          </PanelSection>
        </>
      }
    >
      <BriefEditor key={study.draft.choices.brief} />
      <ChoiceCards
        field={ROLE}
        className="grid grid-cols-[repeat(auto-fit,minmax(128px,1fr))] gap-3"
      />
      <ChoiceCards
        field={PROFILE}
        drawing={(profile) => <FlightProfileDrawing profile={profile} />}
        className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3"
      />
    </StepFrame>
  );
}
