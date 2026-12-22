import { runSearch, type SearchSpec, type SearchState } from "../model/search";

export type SearchRequest =
  | { type: "start"; spec: SearchSpec }
  | { type: "pause" }
  | { type: "resume" };

export interface SearchReport {
  state: SearchState | null;
  done: boolean;
}

/** Longest stretch of work before looking for a pause request. */
const SLICE_MS = 60;

/**
 * Runs a search in short slices, reporting after each. Slices end on time, but
 * the order of designs does not depend on where they end.
 */
export function searchLoop(report: (message: SearchReport) => void) {
  let run: Generator<SearchState, void> | null = null;
  let paused = false;

  const slice = () => {
    if (!run || paused) return;
    const until = performance.now() + SLICE_MS;
    let state: SearchState | null = null;
    let done = false;
    while (!done && performance.now() < until) {
      const step = run.next();
      if (step.done) done = true;
      else state = step.value;
    }
    report({ state, done });
    if (done) run = null;
    else setTimeout(slice);
  };

  return (request: SearchRequest) => {
    if (request.type === "pause") paused = true;
    else {
      if (request.type === "start") run = runSearch(request.spec);
      paused = false;
      slice();
    }
  };
}
