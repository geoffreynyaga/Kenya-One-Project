import {
  clearChoice,
  writeChoices,
  type FieldSpec,
} from "../model/fields";
import { confirmStarts, openStarts, type Start } from "../model/starts";
import { useStudy } from "../state/StudyProvider";
import { Todo } from "./controls";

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

/** Marks a value nobody has confirmed, with where it comes from. */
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
    <p
      id={id}
      className="clear-both m-0 mt-2 flex w-full items-baseline justify-between gap-3 text-small text-ink-muted"
    >
      <span>
        <span className="mr-2 text-small text-accent-dark">
          PROVISIONAL
        </span>
        {basis}
      </span>
      <button
        type="button"
        aria-label={`Confirm ${label.toLowerCase()}`}
        onClick={onConfirm}
        className="text-small text-accent-dark underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Confirm
      </button>
    </p>
  );
}

/** Accepts every open estimate on one step, or in the whole study. */
export function ConfirmStarts({ step }: { step?: string }) {
  const { study, starts, update } = useStudy();
  const open = openStarts(study.draft, starts, step);
  if (open.length === 0) return null;
  return (
    <Todo
      action={`Confirm ${step === undefined ? "all " : ""}${open.length} ${
        open.length === 1 ? "estimate" : "estimates"
      }`}
      onAction={() =>
        update((current) => ({
          ...current,
          draft: confirmStarts(current.draft, open),
        }))
      }
    >
      {open.length === 1
        ? "1 entry is PROVISIONAL"
        : `${open.length} entries are PROVISIONAL`}
    </Todo>
  );
}
