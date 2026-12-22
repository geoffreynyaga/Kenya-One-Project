import { hasChanges, revisionLabel, saveRevision } from "../model/revisions";
import { useStudy } from "../state/StudyProvider";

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
        <button
          type="button"
          onClick={async () => update(await saveRevision(study.draft))}
          className="mt-1.5 block w-full rounded-md bg-studio-fill py-1.5 text-copy font-medium text-ink hover:bg-ink hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
        >
          Keep as revision
        </button>
      ) : null}
    </div>
  );
}
