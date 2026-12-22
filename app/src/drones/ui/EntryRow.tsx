import { useState } from "react";

import { Hint } from "../../components/sheet/Hint";
import {
  isLocked,
  readNumber,
  readText,
  toText,
  toggleLock,
  writeChoices,
  type NumberField,
} from "../model/fields";
import { useStudy } from "../state/StudyProvider";

/** Rounds a slider step to 1, 2 or 5 times a power of ten. */
function niceStep(size: number): number {
  const power = 10 ** Math.floor(Math.log10(size));
  const lead = size / power;
  if (lead < 1.5) return power;
  if (lead < 3.5) return 2 * power;
  return lead < 7.5 ? 5 * power : 10 * power;
}

/**
 * One number to enter, with a slider once it has a value. The slider runs from
 * zero to double the value it had when last grabbed, so its reach comes from
 * this design rather than from a stored range.
 */
export function EntryRow({
  field,
  unit,
  lockable = false,
}: {
  field: NumberField;
  unit?: string;
  lockable?: boolean;
}) {
  const { study, update } = useStudy();
  const text = study.draft.choices[field.id] ?? "";
  const reading = readNumber(study.draft, field);
  const entered = readText(text, field.schema);
  const value = entered.status === "ok" ? entered.value : null;
  /** The value when the slider was grabbed, held until it is let go. */
  const [grabbed, setGrabbed] = useState<number | null>(null);
  const reach = grabbed ?? value;

  const write = (next: string) =>
    update((current) => ({
      ...current,
      draft: writeChoices(current.draft, { [field.id]: next }),
    }));
  const locked = isLocked(study.draft, field.id);
  const unresolved =
    reading.status !== "ok" &&
    !(field.optional && reading.status === "missing");
  const step = reach ? niceStep(Math.abs(reach) / 100) : 1;

  return (
    <div className="px-[18px] py-[9px]">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-value text-ink-body">
          <label htmlFor={field.id}>
            {field.label}{" "}
            <span className="font-mono text-meta text-ink-faint">
              {(unit ?? field.unit) ? `[${unit ?? field.unit}]` : null}
            </span>
          </label>
          <Hint
            inputId={field.id}
            spec={{
              label: field.label,
              body: field.hint,
              typical: field.typical,
              cite: field.cite,
            }}
          />
        </span>
        {lockable && value !== null ? (
          <button
            type="button"
            aria-pressed={locked}
            aria-label={`Lock ${field.label.toLowerCase()}`}
            onClick={() =>
              update((current) => ({
                ...current,
                draft: toggleLock(current.draft, field.id),
              }))
            }
            className="ml-auto font-mono text-micro text-ink-faint hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:text-accent-dark"
          >
            {locked ? "LOCKED" : "LOCK"}
          </button>
        ) : null}
        <input
          id={field.id}
          readOnly={locked}
          inputMode="decimal"
          autoComplete="off"
          value={text}
          onChange={(event) => write(event.target.value)}
          aria-invalid={unresolved}
          aria-describedby={unresolved ? `${field.id}-status` : undefined}
          className="w-[92px] border-b border-dashed border-ink-faint bg-transparent pb-1 text-right font-mono text-value-lg text-ink outline-none read-only:border-transparent focus:border-accent aria-[invalid=true]:border-accent aria-[invalid=true]:bg-accent-wash"
        />
      </div>
      {reading.status === "provisional" ? (
        <p
          id={`${field.id}-status`}
          className="m-0 mt-2 flex items-baseline justify-between gap-3 border-l-2 border-dashed border-accent pl-2 text-body leading-[1.4] text-ink-body"
        >
          <span>
            <span className="mr-2 font-mono text-micro text-accent-dark">
              PROVISIONAL
            </span>
            {field.cite}
          </span>
          <button
            type="button"
            aria-label={`Confirm ${field.label.toLowerCase()}`}
            onClick={() => write(text)}
            className="font-mono text-micro text-accent-dark underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            CONFIRM
          </button>
        </p>
      ) : null}
      {unresolved && reading.status !== "provisional" ? (
        <p
          id={`${field.id}-status`}
          className="m-0 mt-1.5 text-right font-mono text-micro text-accent-dark"
        >
          {reading.message}
        </p>
      ) : null}
      {reach && reach > 0 && !locked ? (
        <input
          type="range"
          aria-label={`${field.label} slider`}
          min={step}
          max={2 * reach}
          step={step}
          value={value ?? reach}
          onPointerDown={() => setGrabbed(value)}
          onPointerUp={() => setGrabbed(null)}
          onPointerCancel={() => setGrabbed(null)}
          onChange={(event) => write(toText(Number(event.target.value)))}
          className="mt-2 block w-full accent-[#e8452b]"
        />
      ) : null}
    </div>
  );
}
