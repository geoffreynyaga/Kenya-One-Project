import { isLocked } from "../model/fields";
import { commercialOf, referenceOf } from "../model/referenceAirframes";
import { sizeFromMission } from "../model/resize";
import { useStudy } from "../state/StudyProvider";
import { Button } from "./controls";

/** Names the real aircraft whose dimensions a study holds, and lets go of it. */
export function ReferenceNote() {
  const {
    study: { draft },
    update,
  } = useStudy();
  const frame = referenceOf(draft);
  const craft = commercialOf(draft);
  const name = frame?.name ?? craft?.name;
  if (!name) return null;
  return (
    <div className="px-5 py-2">
      <p className="m-0">These are the dimensions of {name}.</p>
      <p className="m-0 mb-2.5 mt-1 text-small text-ink-muted">
        {frame
          ? `Drawn with one body and one fin. Keane et al., Tables ${frame.tables}.`
          : craft?.drawn}
      </p>
      <Button
        disabled={isLocked(draft, "referenceAirframe")}
        onClick={() =>
          update((current) => ({
            ...current,
            draft: sizeFromMission(current.draft),
          }))
        }
      >
        Calculate from the mission
      </Button>
    </div>
  );
}
