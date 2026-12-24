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
import { EstimateNote, useEstimate } from "./Estimate";
import { niceStep } from "../../components/chart/niceStep";
import { Slider } from "./Slider";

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
  const { start, confirm, restore } = useEstimate(field);
  const text = start?.value ?? study.draft.choices[field.id] ?? "";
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
    <div className="px-[18px] py-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-copy text-ink-body">
          <label htmlFor={field.id}>
            {field.label}{" "}
            <span className="text-small text-ink-muted">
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
        {lockable && value !== null && !start ? (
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
            className="ml-auto text-small text-ink-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink aria-pressed:text-accent-dark"
          >
            {locked ? "Locked" : "Lock"}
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
          className="w-[84px] border-b border-dashed border-rule bg-transparent pb-0.5 text-right text-copy font-medium text-ink outline-none read-only:border-transparent focus:border-ink aria-[invalid=true]:border-accent aria-[invalid=true]:bg-accent-wash"
        />
      </div>
      {start || reading.status === "provisional" ? (
        <EstimateNote
          id={`${field.id}-status`}
          label={field.label}
          basis={start?.basis ?? field.cite}
          onConfirm={confirm}
        />
      ) : null}
      {unresolved && !start && reading.status !== "provisional" ? (
        <p
          id={`${field.id}-status`}
          className="m-0 mt-1.5 flex justify-end gap-3 text-small text-accent-dark"
        >
          {reading.message}
          {restore ? (
            <button
              type="button"
              aria-label={`Use the estimate for ${field.label.toLowerCase()}`}
              onClick={restore}
              className="underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Use estimate
            </button>
          ) : null}
        </p>
      ) : null}
      {reach && reach > 0 && !locked ? (
        <Slider
          aria-label={`${field.label} slider`}
          min={step}
          max={2 * reach}
          step={step}
          value={value ?? reach}
          onPointerDown={() => setGrabbed(value)}
          onPointerUp={() => setGrabbed(null)}
          onPointerCancel={() => setGrabbed(null)}
          onChange={(event) => write(toText(Number(event.target.value)))}
        />
      ) : null}
    </div>
  );
}
