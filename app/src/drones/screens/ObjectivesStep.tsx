import { useMemo } from "react";

import { LIMITS } from "../model/limitFields";
import {
  judge,
  OBJECTIVES,
  score,
  usedObjectives,
  withAssemblyOf,
} from "../model/objectives";
import { revisionLabel, revisionOf } from "../model/revisions";
import { useStudy } from "../state/StudyProvider";
import { CalculationGate } from "../ui/CalculationGate";
import { CompareTable, type CompareRow } from "../ui/CompareTable";
import { EntryRow } from "../ui/EntryRow";
import { PriorityRow } from "../ui/PriorityRow";
import { SheetFrame } from "../ui/SheetFrame";

export function ObjectivesStep() {
  const { study } = useStudy();
  const { draft } = study;
  const rows = useMemo<CompareRow[]>(() => {
    const current = judge(draft);
    const pinned = study.pins.flatMap((id) => {
      const revision = revisionOf(study, id);
      return revision
        ? [
            {
              id,
              label: revisionLabel(study, id),
              judged: judge(withAssemblyOf(draft, revision.draft)),
            },
          ]
        : [];
    });
    return [
      { id: "current", label: "Current", judged: current },
      ...pinned,
    ].map((row) => ({
      ...row,
      score:
        current.values && row.judged.values
          ? score(draft, current.values, row.judged.values)
          : null,
    }));
  }, [draft, study]);
  const used = usedObjectives(draft);
  const { result, refusal } = rows[0].judged;
  let standing: string | null = null;
  if (result.status === "ok") standing = refusal ?? "Meets checked limits";

  return (
    <SheetFrame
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
          <div className="mt-2 border-t border-rule-mid pt-2">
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
          <p className="mb-0 mt-4 max-w-[72ch] text-value leading-[1.6] text-ink-muted">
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
    </SheetFrame>
  );
}
