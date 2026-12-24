import { optionLabel, readChoice } from "../model/fields";
import { LANDING, landingOf, LAUNCH } from "../model/launchFields";
import { phasesOf } from "../model/missionFields";
import { useStudy } from "../state/StudyProvider";

/** The flight in order, from launch to landing. */
export function PhaseStrip() {
  const { draft } = useStudy().study;
  const phases = phasesOf(draft);
  if (phases.length === 0) return null;

  const steps = [
    { id: "launch", label: optionLabel(LAUNCH, readChoice(draft, LAUNCH)) },
    ...phases,
    { id: "landing", label: optionLabel(LANDING, landingOf(draft)) },
  ];
  return (
    <ol
      aria-label="Phases in order"
      className="m-0 flex list-none flex-wrap items-center gap-y-3 p-0 text-copy text-ink"
    >
      {steps.map(({ id, label }, index) => (
        <li key={id} className="flex items-center">
          {index ? (
            <span aria-hidden="true" className="mx-3 w-8 border-t border-ink" />
          ) : null}
          {label === "Not chosen" ? (
            <span className="text-attention-line">
              {id === "launch" ? "Launch" : "Landing"} not chosen
            </span>
          ) : (
            label
          )}
        </li>
      ))}
    </ol>
  );
}
