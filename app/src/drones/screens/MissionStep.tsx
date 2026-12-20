import { Link } from "react-router-dom";
import { HEADWIND, RESERVE_SHARE } from "../model/energyFields";
import { useStudy } from "../state/StudyProvider";
import { EntryRow } from "../ui/EntryRow";
import { PROFILE, ROLE } from "../model/missionFields";
import { BriefEditor } from "../ui/BriefEditor";
import { ChoiceCards } from "../ui/ChoiceCards";
import { FlightProfileDrawing } from "../ui/FlightProfileDrawing";
import { PhaseStrip } from "../ui/PhaseStrip";
import { StepFrame } from "../ui/StepFrame";

export function MissionStep() {
  const { study } = useStudy();
  return (
    <StepFrame step="mission" title="Mission">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="m-0 text-[24px] font-normal">
          What should the drone do?
        </h2>
        <Link
          to={`/drones/${study.id}/layout`}
          className="text-value text-ink-label underline"
        >
          Choose a layout directly →
        </Link>
      </div>
      <BriefEditor key={study.draft.choices.brief} />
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
      <details className="max-w-[860px]">
        <summary className="cursor-pointer text-value text-ink-label">
          Headwind and battery reserve
        </summary>
        <div className="mt-2 grid bg-field sm:grid-cols-2">
          <EntryRow field={HEADWIND} />
          <EntryRow field={RESERVE_SHARE} />
        </div>
      </details>
    </StepFrame>
  );
}
