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
      className="font-medium text-ink hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:font-normal disabled:text-ink-muted disabled:no-underline"
    >
      Undo
    </button>
  );
}

export function SaveStatus() {
  const { saveState } = useStudy();
  return (
    <span role="status" className="whitespace-nowrap">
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
    <div className="z-20 m-3 shadow-panel lg:absolute lg:left-[232px] lg:right-[328px] lg:top-0">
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
    </div>
  );
}
