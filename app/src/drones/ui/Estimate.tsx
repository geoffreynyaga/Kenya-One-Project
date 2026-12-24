import {
  clearChoice,
  writeChoices,
  type FieldSpec,
} from "../model/fields";
import { waitingFields } from "../model/requirements";
import { confirmStarts, openStarts, type Start } from "../model/starts";
import { useStudy } from "../state/StudyProvider";
import { Button } from "./controls";

/** The estimate standing in for `field`, and how to accept or restore it. */
export function useEstimate(field: FieldSpec): {
  /** Undefined once something has been entered, even a blank. */
  start: Start | undefined;
  confirm: () => void;
  /** Present when an entry could give way to an estimate. */
  restore: (() => void) | undefined;
} {
  const { study, starts, update } = useStudy();
  const entered = study.draft.choices[field.id];
  const start = starts.byId.get(field.id);
  return {
    start: entered === undefined ? start : undefined,
    confirm: () =>
      update((current) => ({
        ...current,
        draft: writeChoices(current.draft, {
          [field.id]: entered ?? start?.value ?? "",
        }),
      })),
    restore:
      start && entered !== undefined
        ? () =>
            update((current) => ({
              ...current,
              draft: clearChoice(current.draft, field.id),
            }))
        : undefined,
  };
}

/** Says a value is an estimate and where it comes from, until confirmed. */
export function EstimateNote({
  id,
  label,
  basis,
  onConfirm,
}: {
  id?: string;
  label: string;
  basis?: string;
  onConfirm: () => void;
}) {
  return (
    <div className="clear-both flex w-full items-center justify-between gap-2.5 pt-1.5">
      <span id={id} className="min-w-0 text-small text-ink-muted">
        Estimate.{basis ? ` ${basis}` : null}
      </span>
      <Button
        className="flex-none !px-3"
        aria-label={`Confirm ${label.toLowerCase()}`}
        onClick={onConfirm}
      >
        Confirm
      </Button>
    </div>
  );
}

/** "Wing area, aspect ratio and mean chord", from labels in sentence case. */
export const listOf = (words: string[]) =>
  new Intl.ListFormat("en-GB").format(
    words.map((word, i) =>
      i ? word.charAt(0).toLowerCase() + word.slice(1) : word
    )
  );

/**
 * What one step waits for, or the whole study without a step, with one button
 * that accepts every estimate. `results` names the figures held back meanwhile.
 */
export function ConfirmStarts({
  step,
  results = [],
}: {
  step?: string;
  results?: string[];
}) {
  const { study, starts, update } = useStudy();
  const open = openStarts(study.draft, starts, step);
  const estimated = new Set(open.map(({ field }) => field.id));
  const others = step
    ? waitingFields(study.draft, step)
        .filter(({ id }) => !estimated.has(id))
        .map(({ label }) => label)
    : [];
  const count = open.length || others.length;
  if (count === 0) return null;
  const plural = count === 1 ? "" : "s";

  return (
    <section className="bg-attention-wash px-5 pb-5 pt-[18px] text-ink">
      <h2 className="m-0 text-lead font-semibold">
        {open.length
          ? `${count} estimate${plural} to confirm${step ? "" : " in this study"}`
          : `${count} ${count === 1 ? "entry" : "entries"} to make`}
      </h2>
      {results.length ? (
        <p className="m-0 mt-1 text-ink-body">
          {listOf(results)} {results.length === 1 ? "needs" : "need"}{" "}
          {open.length + others.length === 1 ? "this" : "these"} first.
        </p>
      ) : null}
      {others.length ? (
        <p className="m-0 mt-1 text-ink-body">
          {open.length ? "Also set " : "Set "}
          {listOf(others).replace(/^./, (first) => first.toLowerCase())}.
        </p>
      ) : null}
      {open.length ? (
        <button
          type="button"
          onClick={() =>
            update((current) => ({
              ...current,
              draft: confirmStarts(current.draft, open),
            }))
          }
          className={`mt-3.5 min-h-[40px] rounded-md px-4 text-copy font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
            step
              ? "bg-attention hover:bg-attention-hover active:bg-attention"
              : "bg-ink text-white hover:bg-ink-body active:bg-ink"
          }`}
        >
          {count === 1 ? "Confirm this estimate" : `Confirm all ${count}`}
        </button>
      ) : null}
    </section>
  );
}
