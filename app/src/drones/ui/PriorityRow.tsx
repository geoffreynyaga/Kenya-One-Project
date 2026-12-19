import { Hint } from "../../components/sheet/Hint";
import { writeChoices } from "../model/fields";
import {
  WEIGHT_MAX,
  weightId,
  weightOf,
  type Objective,
} from "../model/objectives";
import { useStudy } from "../state/StudyProvider";

/** How much one objective counts. At zero it plays no part. */
export function PriorityRow({ objective }: { objective: Objective }) {
  const { study, update } = useStudy();
  const id = weightId(objective);
  const weight = weightOf(study.draft, objective);
  return (
    <div className="px-[18px] py-[9px]">
      <div className="flex items-center justify-between gap-3 text-value text-ink-body">
        <span className="flex items-center gap-2">
          <label htmlFor={id}>{objective.label}</label>
          <Hint
            inputId={id}
            spec={{ label: objective.label, body: objective.hint }}
          />
        </span>
        <span
          className={`font-mono ${weight ? "text-value-lg text-ink" : "text-note text-ink-faint"}`}
        >
          {weight || "Not used"}
        </span>
      </div>
      <input
        id={id}
        type="range"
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
        className="mt-2 block w-full accent-[#e8452b]"
      />
    </div>
  );
}
