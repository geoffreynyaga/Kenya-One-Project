import {
  clearChoice,
  writeChoices,
  type FieldSpec,
} from "../model/fields";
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
      className="clear-both m-0 mt-2 flex w-full items-baseline justify-between gap-3 border-l-2 border-dashed border-accent pl-2 text-body leading-[1.4] text-ink-body"
    >
      <span>
        <span className="mr-2 font-mono text-micro text-accent-dark">
          PROVISIONAL
        </span>
        {basis}
      </span>
      <button
        type="button"
        aria-label={`Confirm ${label.toLowerCase()}`}
        onClick={onConfirm}
        className="font-mono text-micro text-accent-dark underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        CONFIRM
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
    <div className="px-[18px] py-3">
      <Button
        className="w-full"
        onClick={() =>
          update((current) => ({
            ...current,
            draft: confirmStarts(current.draft, open),
          }))
        }
      >
        Confirm {step === undefined ? "all " : ""}
        {open.length} {open.length === 1 ? "estimate" : "estimates"}
      </Button>
    </div>
  );
}
