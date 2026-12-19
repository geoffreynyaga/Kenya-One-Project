import { LANDING, LAUNCH } from "../model/launchFields";
import { ChoiceCards } from "../ui/ChoiceCards";
import { LaunchDrawing } from "../ui/LaunchDrawing";
import { StepFrame } from "../ui/StepFrame";

export function LaunchStep() {
  return (
    <StepFrame step="launch" title="Launch and landing">
      <ChoiceCards
        field={LAUNCH}
        drawing={(method) => <LaunchDrawing method={method} />}
        className="grid grid-cols-2 gap-[14px] lg:grid-cols-4"
      />
      <ChoiceCards
        field={LANDING}
        className="grid grid-cols-2 gap-[14px] sm:grid-cols-3 lg:grid-cols-5"
      />
    </StepFrame>
  );
}
