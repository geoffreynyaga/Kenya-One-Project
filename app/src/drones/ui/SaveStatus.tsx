import { useStudy } from "../state/StudyProvider";
import { Button, Notice } from "./controls";
import { downloadJson } from "./download";

export function UndoButton() {
  const { canUndo, undo } = useStudy();
  return (
    <button
      type="button"
      disabled={!canUndo}
      onClick={undo}
      className="uppercase text-panel hover:text-white hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:text-ink-faint disabled:no-underline"
    >
      Undo
    </button>
  );
}

export function SaveStatus() {
  const { saveState } = useStudy();
  return (
    <span role="status" className="whitespace-nowrap uppercase">
      {saveState === "saving" ? "Saving" : null}
      {saveState === "saved" ? "Saved locally" : null}
      {saveState === "failed" || saveState === "conflict" ? "Not saved" : null}
    </span>
  );
}

/** Says what went wrong with a save and how to keep the work. */
export function SaveProblem() {
  const { study, saveState, retry } = useStudy();
  if (saveState !== "failed" && saveState !== "conflict") return null;

  return (
    <Notice
        actions={
          <>
            <Button onClick={() => downloadJson(`${study.name}.json`, study)}>
              Download my edits
            </Button>
            {saveState === "failed" ? (
              <Button onClick={retry}>Try again</Button>
            ) : (
              <Button onClick={() => window.location.reload()}>
                Load the other version
              </Button>
            )}
          </>
        }
      >
        {saveState === "failed"
          ? "Your latest edits are not saved. They will be lost if you close this tab."
          : "This study was changed in another tab. Your latest edits are only in this one."}
    </Notice>
  );
}
