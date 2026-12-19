import { optionLabel } from "../model/fields";
import { useStudy } from "../state/StudyProvider";
import {
  LANDING,
  landingField,
  landingOf,
  LAUNCH,
} from "../model/launchFields";
import { ChoiceCards } from "../ui/ChoiceCards";
import { LaunchDrawing } from "../ui/LaunchDrawing";
import { StepFrame } from "../ui/StepFrame";

export function LaunchStep() {
  const {
    study: { draft },
  } = useStudy();
  const field = landingField(draft);
  const landing = landingOf(draft);
  return (
    <StepFrame step="launch" title="Launch and landing">
      <ChoiceCards
        field={LAUNCH}
        drawing={(method) => <LaunchDrawing method={method} />}
        className="grid grid-cols-2 gap-[14px] lg:grid-cols-4"
      />
      {field ? (
        <ChoiceCards
          field={field}
          className="grid grid-cols-2 gap-[14px] lg:w-1/2"
        />
      ) : null}
      {!field && landing ? (
        <p className="m-0 text-body text-ink-muted">
          Landing · {optionLabel(LANDING, landing)}
        </p>
      ) : null}
    </StepFrame>
  );
}
