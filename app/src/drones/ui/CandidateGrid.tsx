import { geometryOf } from "../model/designFields";
import { writeChoices } from "../model/fields";
import type { SearchRun } from "../state/useSearch";
import { scoreLabel } from "./CompareTable";
import { PlanView, planReach } from "./PlanView";

/** The best designs so far as plan views at one scale. */
export function CandidateGrid({
  run,
  selected,
  onSelect,
}: {
  run: SearchRun;
  selected: number | null;
  onSelect: (index: number) => void;
}) {
  const { best, unbeaten } = run.state ?? { best: [], unbeaten: [] };
  const shapes = best.map((candidate) => ({
    candidate,
    geometry: geometryOf(writeChoices(run.spec.draft, candidate.choices)),
  }));
  const reach = Math.max(
    ...shapes.map(({ geometry }) => planReach(geometry)),
    0
  );
  return (
    <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 xl:grid-cols-4">
      {shapes.map(({ candidate, geometry }) => (
        <li key={candidate.index}>
          <button
            type="button"
            aria-pressed={selected === candidate.index}
            onClick={() => onSelect(candidate.index)}
            className="block w-full border border-rule bg-field px-3 pb-2.5 pt-2 text-left hover:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:border-ink aria-pressed:shadow-[inset_3px_0_0_#e8452b,0_0_0_1px_#14171a]"
          >
            <PlanView
              geometry={geometry}
              reach={reach}
              label={`Design ${candidate.index} from above`}
            />
            <span className="mt-1 flex items-baseline justify-between gap-2 font-mono">
              <span className="text-value text-ink">
                {scoreLabel(candidate.score)}
              </span>
              <span className="text-note text-ink-muted">
                {unbeaten.some(({ index }) => index === candidate.index)
                  ? "Unbeaten"
                  : `No. ${candidate.index}`}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
