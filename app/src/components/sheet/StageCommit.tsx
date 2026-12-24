import { useAtom, useSetAtom } from "jotai";
import { useCallback } from "react";

import { committedStagesAtom, confirmQuantitiesAtom } from "../../domain/atoms";
import { Stage, STAGE_LABELS } from "../../domain/stages";
import { Attention } from "./SheetFrame";

/** Hoisted so the default does not change identity on every render. */
const NO_QUANTITIES: string[] = [];

/**
 * A stage's confirmation, and the two things that change it.
 *
 * Confirming is the reader saying the sheet is settled; every sheet downstream
 * waits on it. Editing anything afterwards withdraws it, because the
 * confirmation described the numbers as they were and no longer describes
 * these.
 *
 * `quantities` are the shared keys this stage owns. Confirming the sheet
 * confirms them too: a reader who agreed with the values already shown had
 * otherwise no way to say so, and the sheets downstream went on asking to have
 * them confirmed in the very stage that had just been signed off. Editing one
 * confirms it on its own, because writing a provisional atom is a decision.
 */
export function useStageCommit(
  stage: Stage,
  quantities: string[] = NO_QUANTITIES
) {
  const [committed, setCommitted] = useAtom(committedStagesAtom);
  const confirmQuantities = useSetAtom(confirmQuantitiesAtom);
  const set = useCallback(
    (value: boolean) =>
      setCommitted((current) =>
        current[stage] === value ? current : { ...current, [stage]: value }
      ),
    [setCommitted, stage]
  );

  const confirm = useCallback(() => {
    set(true);
    if (quantities.length > 0) confirmQuantities(quantities);
  }, [confirmQuantities, quantities, set]);

  return {
    confirmed: committed[stage],
    confirm,
    withdraw: useCallback(() => set(false), [set]),
  };
}

/** Says whether later sheets can use this one yet, and lets them. */
export function StageCommitBar({
  stage,
  quantities,
  onConfirm,
}: {
  stage: Stage;
  /** Shared keys this stage owns, confirmed along with it. */
  quantities?: string[];
  /** Publish whatever this sheet computed. Runs before the stage is marked. */
  onConfirm?: () => void;
}) {
  const { confirmed, confirm } = useStageCommit(stage, quantities);

  if (confirmed)
    return (
      <p className="m-0 px-5 py-4">
        Later sheets use these values. Changing an entry holds them back until
        you confirm again.
      </p>
    );
  return (
    <Attention
      title="Later sheets wait for this one"
      action={`Confirm ${STAGE_LABELS[stage].toLowerCase()}`}
      onAction={() => {
        onConfirm?.();
        confirm();
      }}
    >
      Check the entries and results, then confirm them.
    </Attention>
  );
}
