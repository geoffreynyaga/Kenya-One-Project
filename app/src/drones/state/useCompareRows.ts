import { useMemo } from "react";

import { judge, score, withAssemblyOf } from "../model/objectives";
import { revisionLabel, revisionOf } from "../model/revisions";
import type { CompareRow } from "../ui/CompareTable";
import { useStudy } from "./StudyProvider";

/** The current design and each pinned one, flying the current mission. */
export function useCompareRows(): CompareRow[] {
  const { study } = useStudy();
  const { draft } = study;
  return useMemo(() => {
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
}
