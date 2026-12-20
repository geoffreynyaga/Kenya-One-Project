import { useState, type ReactNode } from "react";

import { geometryOf } from "../model/designFields";
import {
  optionLabel,
  readChoice,
  toText,
  writeChoices,
} from "../model/fields";
import { judge, usedObjectives } from "../model/objectives";
import {
  PIN_LIMIT,
  saveRevision,
  togglePin,
} from "../model/revisions";
import { problemWith } from "../model/requirements";
import { BUDGET, sameStart, searchKey, type Candidate } from "../model/search";
import { METHOD, REACH, SEED, variablesOf } from "../model/searchFields";
import { useStudy } from "../state/StudyProvider";
import { useSearch, type SearchRun } from "../state/useSearch";
import { AirframeView } from "../ui/AirframeView";
import { CalculationGate } from "../ui/CalculationGate";
import { CandidateGrid } from "../ui/CandidateGrid";
import { CompareTable, scoreLabel } from "../ui/CompareTable";
import { ChoiceRows } from "../ui/ChoiceRows";
import { Button, ButtonLink, Notice } from "../ui/controls";
import { EntryRow } from "../ui/EntryRow";
import { StepFrame } from "../ui/StepFrame";
import { Unavailable } from "../ui/Unavailable";

/** One find beside the design the search started from, and what to do with it. */
function CandidateDetail({
  run,
  candidate,
  stale,
}: {
  run: SearchRun;
  candidate: Candidate;
  stale: boolean;
}) {
  const { study, update } = useStudy();
  const { draft } = run.spec;
  const design = writeChoices(draft, candidate.choices);
  const geometry = geometryOf(design);
  const full = study.pins.length >= PIN_LIMIT;

  return (
    <section aria-label={`Design ${candidate.index}`}>
      <div className="mb-4 flex flex-wrap gap-3">
        <Button
          primary
          disabled={stale}
          onClick={() =>
            update((current) => ({
              ...current,
              draft: writeChoices(current.draft, candidate.choices),
            }))
          }
        >
          Use this shape
        </Button>
        <Button
          disabled={stale || full}
          onClick={async () => {
            const apply = await saveRevision(design);
            update((current) => {
              const kept = apply(current);
              const { id } = kept.revisions[kept.revisions.length - 1];
              return kept.revisions.length > current.revisions.length
                ? togglePin(id)(kept)
                : kept;
            });
          }}
        >
          Keep and pin
        </Button>
      </div>
      {full ? (
        <p className="mb-4 mt-0 text-copy text-ink-muted">
          All {PIN_LIMIT} pins are in use. Unpin a revision to keep another.
        </p>
      ) : null}
      {geometry.thickness === null ? null : (
        <AirframeView
          geometry={geometry}
          thickness={geometry.thickness}
          parent={geometryOf(draft)}
        />
      )}
      <CompareTable
        draft={draft}
        rows={[
          { id: "start", label: "Started from", judged: judge(draft), score: 1 },
          {
            id: "found",
            label: `No. ${candidate.index}`,
            judged: judge(design),
            score: candidate.score,
          },
        ]}
      />
    </section>
  );
}

/** The best find of each method, started from the same design. */
function MethodComparison({ runs }: { runs: SearchRun[] }) {
  const { draft } = runs[0].spec;
  return (
    <section aria-labelledby="methods">
      <h3 id="methods" className="m-0 mb-2 text-copy text-ink">
        Best of each method
      </h3>
      <CompareTable
        draft={draft}
        rows={runs.flatMap(({ spec, state }) => {
          const best = state?.best[0];
          if (!best) return [];
          const method = readChoice(spec.draft, METHOD);
          return [
            {
              id: method ?? "",
              label: `${optionLabel(METHOD, method)}, no. ${best.index}`,
              judged: judge(writeChoices(spec.draft, best.choices)),
              score: best.score,
            },
          ];
        })}
      />
    </section>
  );
}

export function SearchStep() {
  const { study } = useStudy();
  const { draft } = study;
  const search = useSearch();
  const { run, other, status } = search;
  const [selected, setSelected] = useState<number | null>(null);

  const ready = judge(draft);
  const variables = variablesOf(draft);
  const used = usedObjectives(draft);
  const entriesOpen = [METHOD, REACH, SEED].some((field) => problemWith(draft, field));
  const canStart =
    ready.values !== null &&
    used.length > 0 &&
    variables.length > 0 &&
    !entriesOpen;
  const stale = run !== null && run.key !== searchKey(draft);
  const state = run?.state ?? null;
  const chosen = state?.best.find(({ index }) => index === selected);
  const refusals = Object.entries(state?.refused ?? {}).sort(
    ([, a], [, b]) => b - a
  );
  const busy = status === "running" || status === "paused";

  let waiting: ReactNode = null;
  if (!ready.values && ready.result.status !== "ok")
    waiting = <CalculationGate result={ready.result} />;
  else if (used.length === 0)
    waiting = (
      <Unavailable>
        <p className="m-0 mb-4">A search needs something to aim for.</p>
        <ButtonLink to={`/drones/${study.id}/objectives`}>
          Set a priority
        </ButtonLink>
      </Unavailable>
    );
  else if (entriesOpen)
    waiting = (
      <Unavailable>Choose a method and how far to look around the current design.</Unavailable>
    );
  else if (variables.length === 0)
    waiting = (
      <Unavailable>
        <p className="m-0 mb-4">Every wing dimension is locked.</p>
        <ButtonLink to={`/drones/${study.id}/design`}>Unlock one</ButtonLink>
      </Unavailable>
    );

  const best = state?.best[0];
  return (
    <StepFrame
      step="search"
      title="Search"
      summary={[
        {
          label: "Designs tried",
          value: state && `${state.tried} of ${run?.spec.budget}`,
        },
        { label: "Passed every check", value: state && `${state.ranked}` },
        { label: "Best so far", value: best ? scoreLabel(best.score) : null },
      ]}
      rail={
        <>
          <ChoiceRows field={METHOD} />
          <EntryRow field={REACH} />
          <EntryRow field={SEED} />
          {variables.length ? (
            <dl className="m-0 mt-2 border-t border-rule-hair px-[18px] py-3 text-copy">
              {variables.map(({ id, label, unit, low, high }) => (
                <div
                  key={id}
                  className="flex justify-between gap-3 py-1.5 text-ink-body"
                >
                  <dt>{label}</dt>
                  <dd className="m-0 whitespace-nowrap text-ink">
                    {toText(low, 2)} to {toText(high, 2)} {unit}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </>
      }
    >
      {waiting && !run ? (
        waiting
      ) : (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-3">
            {busy ? (
              <>
                <Button
                  primary
                  onClick={status === "running" ? search.pause : search.resume}
                >
                  {status === "running" ? "Pause" : "Resume"}
                </Button>
                <Button
                  onClick={() => {
                    setSelected(null);
                    search.cancel();
                  }}
                >
                  Cancel
                </Button>
              </>
            ) : (
              <Button
                primary
                disabled={!canStart}
                onClick={() => {
                  setSelected(null);
                  search.start({ draft, budget: BUDGET });
                }}
              >
                {run ? "Search again" : "Start search"}
              </Button>
            )}
            {state ? (
              <div
                role="progressbar"
                aria-label="Designs tried"
                aria-valuenow={state.tried}
                aria-valuemin={0}
                aria-valuemax={run?.spec.budget}
                className="h-1 min-w-[160px] flex-1 rounded-full bg-rule"
              >
                <div
                  className="h-full rounded-full bg-ink"
                  style={{
                    width: `${(100 * state.tried) / (run?.spec.budget ?? 1)}%`,
                  }}
                />
              </div>
            ) : null}
          </div>
          {status === "failed" ? (
            <Notice>The search stopped on an error. Start it again.</Notice>
          ) : null}
          {stale ? (
            <Notice>
              The mission, rules or fixed dimensions changed since this search.
              Search again to use its results.
            </Notice>
          ) : null}
          {status === "done" && state?.best.length === 0 ? (
            <Notice>
              No design passed every check. Look further out, or change the
              requirement most of them missed.
            </Notice>
          ) : null}
          {run && chosen ? (
            <CandidateDetail run={run} candidate={chosen} stale={stale} />
          ) : null}
          {run ? (
            <CandidateGrid
              run={run}
              selected={selected}
              onSelect={(index) => {
                search.pause();
                setSelected(index);
              }}
            />
          ) : null}
          {status === "done" &&
          run &&
          other &&
          sameStart(run.spec.draft, other.spec.draft) ? (
            <MethodComparison runs={[other, run]} />
          ) : null}
          {refusals.length ? (
            <section aria-labelledby="left-out" className="max-w-[640px]">
              <h3 id="left-out" className="m-0 mb-2 text-copy text-ink">
                Why designs were left out
              </h3>
              <dl className="m-0 text-copy">
                {refusals.map(([reason, count]) => (
                  <div
                    key={reason}
                    className="flex justify-between gap-6 border-b border-rule-soft py-2"
                  >
                    <dt className="text-ink-body">{reason}</dt>
                    <dd className="m-0 text-ink">{count}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
        </div>
      )}
    </StepFrame>
  );
}
