import { PROFILE, ROLE } from "../model/missionFields";
import { BriefEditor } from "../ui/BriefEditor";
import { ChoiceCards } from "../ui/ChoiceCards";
import { FlightProfileDrawing } from "../ui/FlightProfileDrawing";
import { PhaseStrip } from "../ui/PhaseStrip";
import { StepFrame } from "../ui/StepFrame";

export function MissionStep() {
  return (
    <StepFrame step="mission" title="Mission">
      <ChoiceCards
        field={ROLE}
        className="grid grid-cols-2 gap-[14px] sm:grid-cols-3 lg:grid-cols-5"
      />
      <ChoiceCards
        field={PROFILE}
        drawing={(profile) => <FlightProfileDrawing profile={profile} />}
        className="grid grid-cols-2 gap-[14px] lg:grid-cols-4"
      />
      <PhaseStrip />
      <BriefEditor />
    </StepFrame>
  );
}
