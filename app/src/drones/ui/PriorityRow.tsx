import { Hint } from "../../components/sheet/Hint";
import { writeChoices } from "../model/fields";
import {
  WEIGHT_MAX,
  weightId,
  weightOf,
  type Objective,
} from "../model/objectives";
import { useStudy } from "../state/StudyProvider";
import { Slider } from "./Slider";

/** How much one objective counts. At zero it plays no part. */
export function PriorityRow({ objective }: { objective: Objective }) {
  const { study, update } = useStudy();
  const id = weightId(objective);
  const weight = weightOf(study.draft, objective);
  return (
    <div className="px-[18px] py-1.5">
      <div className="flex items-center justify-between gap-3 text-copy text-ink-body">
        <span className="flex items-center gap-2">
          <label htmlFor={id}>{objective.label}</label>
          <Hint
            inputId={id}
            spec={{ label: objective.label, body: objective.hint }}
          />
        </span>
        <span
          className={`${weight ? "text-copy text-ink" : "text-small text-ink-muted"}`}
        >
          {weight || "Not used"}
        </span>
      </div>
      <Slider
        id={id}
        min={0}
        max={WEIGHT_MAX}
        step={5}
        value={weight}
        onChange={(event) => {
          const { value } = event.target;
          update((current) => ({
            ...current,
            draft: writeChoices(current.draft, { [id]: value }),
          }));
        }}
      />
    </div>
  );
}
