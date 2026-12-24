import { hasChanges, revisionLabel, saveRevision } from "../model/revisions";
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
    <div className="text-small text-ink-muted">
      <span>{status}</span>
      {changed ? (
        <Button
          onClick={async () => update(await saveRevision(study.draft))}
          className="mt-2 w-full"
        >
          Keep as revision
        </Button>
      ) : null}
    </div>
  );
}
