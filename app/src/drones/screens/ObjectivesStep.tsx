import { LIMITS } from "../model/limitFields";
import { OBJECTIVES, usedObjectives } from "../model/objectives";
import { useCompareRows } from "../state/useCompareRows";
import { useStudy } from "../state/StudyProvider";
import { CalculationGate } from "../ui/CalculationGate";
import { CompareTable } from "../ui/CompareTable";
import { EntryRow } from "../ui/EntryRow";
import { PriorityRow } from "../ui/PriorityRow";
import { StepFrame } from "../ui/StepFrame";

export function ObjectivesStep() {
  const { study } = useStudy();
  const { draft } = study;
  const rows = useCompareRows();
  const used = usedObjectives(draft);
  const { result, refusal } = rows[0].judged;
  let standing: string | null = null;
  if (result.status === "ok") standing = refusal ?? "Meets checked limits";

  return (
    <StepFrame
      step="objectives"
      title="Objectives"
      summary={[
        {
          label: "Objectives in use",
          value: used.length ? `${used.length} of ${OBJECTIVES.length}` : null,
        },
        { label: "Current design", value: standing },
      ]}
      rail={
        <>
          {OBJECTIVES.map((objective) => (
            <PriorityRow key={objective.id} objective={objective} />
          ))}
          <div className="mt-2 border-t border-studio-fill pt-2">
            {LIMITS.map((field) => (
              <EntryRow key={field.id} field={field} />
            ))}
          </div>
        </>
      }
    >
      {result.status === "ok" ? (
        <>
          <CompareTable rows={rows} draft={draft} />
          <p className="mb-0 mt-4 max-w-[72ch] text-copy leading-[1.6] text-ink-muted">
            Overall is the weighted improvement on the current design.{" "}
            {study.pins.length
              ? "Pinned airframes and installed equipment fly the current mission with the same limits and efficiency assumptions."
              : "Pin a revision to compare its airframe and equipment here."}{" "}
            A design that fails a check or a limit is not ranked, whatever the
            priorities.
          </p>
        </>
      ) : (
        <CalculationGate result={result} />
      )}
    </StepFrame>
  );
}
