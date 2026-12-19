import { optionLabel, type ChoiceField } from "../model/fields";

/** A short choice on one line, such as a unit. */
export function Segmented({
  field,
  value,
  onChange,
}: {
  field: ChoiceField;
  value: string | null;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-[18px] py-[9px]">
      <span id={`${field.id}-label`} className="text-value text-ink-body">
        {field.label}
        {value ? null : (
          <span className="ml-2 font-mono text-micro text-accent-dark">
            Choose one.
          </span>
        )}
      </span>
      <div
        role="group"
        aria-labelledby={`${field.id}-label`}
        className="flex border border-rule"
      >
        {field.options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className="px-2.5 py-1.5 font-mono text-micro text-ink-label hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:bg-ink aria-pressed:text-panel"
          >
            {optionLabel(field, option.value)}
          </button>
        ))}
      </div>
    </div>
  );
}
