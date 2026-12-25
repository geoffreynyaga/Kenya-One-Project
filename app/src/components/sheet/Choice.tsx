import { CHOICE_OPTION, CHOICE_TRACK } from "../choiceOption";

/** One of a few options, all in view. */
export function Choice<Value extends string>({
  label,
  note,
  options,
  value,
  onChange,
}: {
  label: string;
  note?: string;
  options: readonly { value: Value; label: string }[];
  value: Value;
  onChange: (next: Value) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-5 py-1.5">
      <span className="font-medium text-ink">
        {label}
        {note ? <span className="font-normal text-ink-muted"> {note}</span> : null}
      </span>
      <div
        role="group"
        aria-label={label}
        className={`flex flex-wrap gap-0.5 rounded-md p-0.5 ${CHOICE_TRACK}`}
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
            className={`min-h-[32px] rounded px-2.5 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${CHOICE_OPTION}`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
