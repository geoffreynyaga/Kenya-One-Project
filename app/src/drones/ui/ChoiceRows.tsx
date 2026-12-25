import { Hint } from "../../components/sheet/Hint";
import { ruledOut } from "../model/engine";
import { readChoice, writeChoices, type ChoiceField } from "../model/fields";
import { useStudy } from "../state/StudyProvider";
import { EstimateNote, useEstimate } from "./Estimate";

/** A choice field as a compact radio list for the entry rail. */
export function ChoiceRows({ field }: { field: ChoiceField }) {
  const { study, update } = useStudy();
  const { start, confirm } = useEstimate(field);
  const selected = start?.value ?? readChoice(study.draft, field);
  return (
    <fieldset className="m-0 border-0 px-5 py-2.5">
      <legend className="float-left mb-2 flex w-full items-center gap-2 p-0 text-copy font-medium text-ink">
        {field.label}
        <Hint
          inputId={field.id}
          spec={{ label: field.label, body: field.hint }}
        />
        {selected ? null : (
          <span className="ml-auto text-small font-normal text-attention-line">
            Choose one.
          </span>
        )}
      </legend>
      {field.options.map((option) => {
        const refusal = ruledOut(study.draft, field.id, option.value);
        return (
          <label
            key={option.value}
            className="clear-both flex cursor-pointer items-start gap-2.5 py-1 text-copy text-ink has-[:disabled]:cursor-not-allowed"
          >
            <input
              type="radio"
              name={field.id}
              value={option.value}
              checked={selected === option.value}
              disabled={refusal !== null}
              onChange={() =>
                update((current) => ({
                  ...current,
                  draft: writeChoices(current.draft, {
                    [field.id]: option.value,
                  }),
                }))
              }
              className="mt-[3px] accent-ink"
            />
            <span>
              {option.label}
              <span className="block text-small text-ink-muted">
                {refusal ?? option.note}
              </span>
            </span>
          </label>
        );
      })}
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
