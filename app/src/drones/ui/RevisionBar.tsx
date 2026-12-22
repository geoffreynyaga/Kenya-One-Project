import {
  hasChanges,
  revisionLabel,
  saveRevision,
} from "../model/revisions";
import { useStudy } from "../state/StudyProvider";
import { Button } from "./controls";

/** Which revision the draft continues from, and the way to keep it. */
export function RevisionBar() {
  const { study, update } = useStudy();
  const { parent } = study.draft;
  const changed = hasChanges(study);
  const from = parent ? `revision ${revisionLabel(study, parent)}` : null;
  let status = "No revision kept yet";
  if (from) status = changed ? `Changed from ${from}` : `Same as ${from}`;

  return (
    <div className="mb-4 flex items-center justify-between gap-4 text-value text-ink-body">
      <span>{status}</span>
      <Button
        disabled={!changed}
        onClick={async () => update(await saveRevision(study.draft))}
      >
        Keep as revision
      </Button>
    </div>
  );
}
