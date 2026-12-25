import { CHOICE_OPTION, CHOICE_TRACK } from "../../components/choiceOption";
import { optionLabel, type ChoiceField } from "../model/fields";
import type { Start } from "../model/starts";
import { EstimateNote } from "./Estimate";

/** A short choice on one line, such as a unit. */
export function Segmented({
  field,
  value: chosen,
  start,
  onChange,
}: {
  field: ChoiceField;
  value: string | null;
  /** Stands in while nothing is chosen. */
  start?: Start;
  onChange: (value: string) => void;
}) {
  const value = chosen ?? start?.value ?? null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 py-2.5">
      <span id={`${field.id}-label`} className="text-copy font-medium text-ink">
        {field.label}
        {value ? null : (
          <span className="ml-2 text-small font-normal text-attention-line">
            Choose one.
          </span>
        )}
      </span>
      <div
        role="group"
        aria-labelledby={`${field.id}-label`}
        className={`flex gap-0.5 rounded-md p-0.5 ${CHOICE_TRACK}`}
      >
        {field.options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className={`min-h-[32px] rounded px-2.5 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${CHOICE_OPTION}`}
          >
            {optionLabel(field, option.value)}
          </button>
        ))}
      </div>
      {chosen === null && start ? (
        <EstimateNote
          label={field.label}
          basis={start.basis}
          onConfirm={() => onChange(start.value)}
        />
      ) : null}
    </div>
  );
}
