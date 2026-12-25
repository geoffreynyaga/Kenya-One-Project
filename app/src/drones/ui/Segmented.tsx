import { CHOICE_OPTION, CHOICE_TRACK } from "../../components/choiceOption";
import { optionLabel, type ChoiceField } from "../model/fields";
import type { Start } from "../model/starts";
import { EstimateNote } from "./Estimate";

/** A short choice on one line, such as a unit. */
export function Segmented({
  field,
  value: chosen,
  start,
  refusal,
  onChange,
}: {
  field: ChoiceField;
  value: string | null;
  /** Stands in while nothing is chosen. */
  start?: Start;
  /** Why an option cannot be chosen now, or null. */
  refusal?: (value: string) => string | null;
  onChange: (value: string) => void;
}) {
  const value = chosen ?? start?.value ?? null;
  const reasons = field.options.flatMap(
    (option) => refusal?.(option.value) ?? []
  );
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
            disabled={Boolean(refusal?.(option.value))}
            onClick={() => onChange(option.value)}
            className={`min-h-[32px] rounded px-2.5 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60 ${CHOICE_OPTION}`}
          >
            {optionLabel(field, option.value)}
          </button>
        ))}
      </div>
      {reasons.map((reason) => (
        <p key={reason} className="m-0 w-full text-small text-ink-muted">
          {reason}
        </p>
      ))}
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
