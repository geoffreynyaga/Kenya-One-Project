import { Hint } from "../../components/sheet/Hint";
import { readChoice, writeChoices, type ChoiceField } from "../model/fields";
import { useStudy } from "../state/StudyProvider";
import { EstimateNote, useEstimate } from "./Estimate";

/** A choice field as a compact radio list for the entry rail. */
export function ChoiceRows({ field }: { field: ChoiceField }) {
  const { study, update } = useStudy();
  const { start, confirm } = useEstimate(field);
  const selected = start?.value ?? readChoice(study.draft, field);
  return (
    <fieldset className="m-0 border-0 px-[18px] py-[9px]">
      <legend className="float-left mb-2 flex w-full items-center gap-2 p-0 text-value text-ink-body">
        {field.label}
        <Hint
          inputId={field.id}
          spec={{ label: field.label, body: field.hint }}
        />
        {selected ? null : (
          <span className="ml-auto font-mono text-micro text-accent-dark">
            Choose one.
          </span>
        )}
      </legend>
      {field.options.map((option) => (
        <label
          key={option.value}
          className="clear-both flex cursor-pointer items-start gap-2.5 py-1.5 text-value text-ink"
        >
          <input
            type="radio"
            name={field.id}
            value={option.value}
            checked={selected === option.value}
            onChange={() =>
              update((current) => ({
                ...current,
                draft: writeChoices(current.draft, {
                  [field.id]: option.value,
                }),
              }))
            }
            className="mt-0.5 accent-[#e8452b]"
          />
          <span>
            {option.label}
            <span className="mt-1 block text-body leading-[1.4] text-ink-muted">
              {option.note}
            </span>
          </span>
        </label>
      ))}
      {start ? (
        <EstimateNote
          label={field.label}
          basis={start.basis}
          onConfirm={confirm}
        />
      ) : null}
    </fieldset>
  );
}
