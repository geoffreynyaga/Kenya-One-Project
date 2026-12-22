import { optionLabel } from "../model/fields";
import {
  LANDING,
  landingField,
  landingOf,
  LAUNCH,
} from "../model/launchFields";
import { LIMITS } from "../model/limitFields";
import { useStudy } from "../state/StudyProvider";
import { ChoiceCards } from "../ui/ChoiceCards";
import { EntryRow } from "../ui/EntryRow";
import { LaunchDrawing } from "../ui/LaunchDrawing";
import { StepFrame } from "../ui/StepFrame";

const CARDS = "grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3";

export function LaunchStep() {
  const {
    study: { draft },
  } = useStudy();
  const field = landingField(draft);
  const landing = landingOf(draft);
  return (
    <StepFrame
      step="launch"
      title="Launch and landing"
      rail={
        <>
          <h2 className="m-0 px-[18px] py-2 text-copy font-semibold text-ink">
            Launch and transport limits
          </h2>
          {LIMITS.map((limit) => (
            <EntryRow key={limit.id} field={limit} />
          ))}
        </>
      }
    >
      <ChoiceCards
        field={LAUNCH}
        drawing={(method) => <LaunchDrawing method={method} />}
        className={CARDS}
      />
      {field ? <ChoiceCards field={field} className={CARDS} /> : null}
      {!field && landing ? (
        <p className="m-0">Landing · {optionLabel(LANDING, landing)}</p>
      ) : null}
    </StepFrame>
  );
}
