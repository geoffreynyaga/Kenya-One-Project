import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { toggleLock, writeChoices } from "../model/fields";
import { judge, score as scoreOf } from "../model/objectives";
import { runSearch, sameStart, searchKey, type SearchState } from "../model/search";
import { variablesOf } from "../model/searchFields";
import type { Draft } from "../model/study";
import { searchLoop, type SearchReport } from "../state/searchLoop";
import { setStudyStore } from "../storage/studyStore";
import { FLYING_WING } from "./fixtures";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => {
  setStudyStore(null);
  vi.unstubAllGlobals();
});

const CHOICES = {
  ...FLYING_WING,
  mount: "belly",
  rootChord: "0.6",
  tipChord: "0.4",
  searchMethod: "random",
  searchReach: "30",
  "weight.mass": "60",
  "weight.span": "30",
};
const draftWith = (changes: Record<string, string> = {}): Draft =>
  testStudy({ ...CHOICES, ...changes }).draft;

function finish(draft: Draft, budget = 120): SearchState {
  let last: SearchState | null = null;
  for (const state of runSearch({ draft, budget })) last = state;
  if (!last) throw new Error("The search gave nothing.");
  return last;
}

test("a replay is identical and another seed is not", () => {
  expect(finish(draftWith())).toEqual(finish(draftWith()));
  expect(finish(draftWith({ searchSeed: "7" })).best).not.toEqual(
    finish(draftWith()).best
  );
});

test("bounds come from the design and the span limit", () => {
  const [span, root] = variablesOf(draftWith());
  expect(span.low).toBeCloseTo(2.8, 12);
  expect(span.high).toBe(5);
  expect([root.low, root.high]).toEqual([
    expect.closeTo(0.42, 12),
    expect.closeTo(0.78, 12),
  ]);
});

test("a locked dimension never moves", () => {
  const draft = toggleLock(draftWith(), "span");
  expect(variablesOf(draft).map(({ id }) => id)).not.toContain("span");
  finish(draft).best.forEach(({ choices }) =>
    expect(choices).not.toHaveProperty("span")
  );
});

test("every shown design passes when judged again from its text", () => {
  const draft = draftWith();
  const { best, ranked, refused, tried } = finish(draft);
  expect(best.length).toBeGreaterThan(1);
  expect(best.length).toBeLessThanOrEqual(12);
  best.forEach(({ choices, values }) => {
    const again = judge(writeChoices(draft, choices));
    expect(again.refusal).toBeNull();
    expect(again.values).toEqual(values);
  });
  const left = Object.values(refused).reduce((sum, count) => sum + count, 0);
  expect(ranked + left).toBe(tried);
  const scores = best.map(({ score }) => score);
  expect([...scores].sort((a, b) => b - a)).toEqual(scores);
});

test("no ranked design beats an unbeaten one", () => {
  const { unbeaten, best } = finish(draftWith());
  const worse = ([mass, , , , span]: number[], other: number[]) =>
    other[0] <= mass && other[4] <= span && (other[0] < mass || other[4] < span);
  unbeaten.forEach(({ values }) =>
    best.forEach((item) => expect(worse(values, item.values)).toBe(false))
  );
});

test("there is no winner when nothing qualifies", () => {
  const { best, ranked } = finish(draftWith({ launchSpeed: "5" }), 40);
  expect(best).toEqual([]);
  expect(ranked).toBe(0);
});

test("using a find keeps its results, changing the mission does not", () => {
  const draft = draftWith();
  const [{ choices }] = finish(draft, 60).best;
  expect(searchKey(writeChoices(draft, choices))).toBe(searchKey(draft));
  expect(searchKey(draftWith({ payloadMass: "6" }))).not.toBe(
    searchKey(draft)
  );
  expect(searchKey(draftWith({ "weight.mass": "10" }))).not.toBe(
    searchKey(draft)
  );
});

test("evolution replays, keeps locks and starts from the random designs", () => {
  const draft = toggleLock(draftWith({ searchMethod: "evolution" }), "tipChord");
  const first = finish(draft, 150);
  expect(first).toEqual(finish(draft, 150));
  first.best.forEach(({ choices }) =>
    expect(choices).not.toHaveProperty("tipChord")
  );
  const random = toggleLock(draftWith(), "tipChord");
  expect(finish(draft, 10)).toEqual(finish(random, 10));
  expect(first.best).not.toEqual(finish(random, 150).best);
});

test("evolution stays between the bounds and finds what passes", () => {
  const draft = draftWith({ searchMethod: "evolution" });
  const baseline = judge(draft).values ?? [];
  const bounds = variablesOf(draft);
  const { best, tried } = finish(draft, 200);
  expect(tried).toBe(200);
  best.forEach(({ choices, point, values, score }) => {
    point.forEach((value) => {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    });
    bounds.forEach(({ id, low, high }) => {
      expect(Number(choices[id])).toBeGreaterThanOrEqual(low - 1e-4);
      expect(Number(choices[id])).toBeLessThanOrEqual(high + 1e-4);
    });
    const again = judge(writeChoices(draft, choices));
    expect(again.refusal).toBeNull();
    expect(scoreOf(draft, baseline, values)).toBe(score);
  });
});

test("methods are compared only from the same start", () => {
  const random = draftWith();
  const evolution = draftWith({ searchMethod: "evolution" });
  expect(sameStart(random, evolution)).toBe(true);
  expect(sameStart(random, draftWith({ span: "4.2" }))).toBe(false);
  expect(sameStart(random, draftWith({ searchSeed: "3" }))).toBe(false);
});

test("pausing holds the search and resuming gives the same end", async () => {
  const spec = { draft: draftWith(), budget: 120 };
  const reports: SearchReport[] = [];
  const handle = searchLoop((report) => reports.push(report));
  handle({ type: "start", spec });
  handle({ type: "pause" });
  const held = reports.length;
  await new Promise((resolve) => {
    setTimeout(resolve, 30);
  });
  expect(reports).toHaveLength(held);
  handle({ type: "resume" });
  await vi.waitFor(() => expect(reports.at(-1)?.done).toBe(true));
  const last = reports.filter(({ state }) => state).at(-1)?.state;
  expect(last).toEqual(finish(spec.draft));
});

test("a find can be pinned without changing the current design", async () => {
  class InlineWorker {
    onmessage: ((event: { data: SearchReport }) => void) | null = null;

    private handle = searchLoop((data) => this.onmessage?.({ data }));

    postMessage(request: Parameters<typeof this.handle>[0]) {
      this.handle(request);
    }

    terminate() {
      this.onmessage = null;
    }
  }
  vi.stubGlobal("Worker", InlineWorker);
  const user = userEvent.setup();
  const study = testStudy(CHOICES);
  const { rows } = renderDrones("/search", study);
  await user.click(await screen.findByRole("button", { name: "Start search" }));
  const [first] = await screen.findAllByRole("button", {
    name: /from above/,
  });
  await user.click(first);
  expect(screen.getByRole("button", { name: "Resume" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Keep and pin" }));
  await vi.waitFor(() =>
    expect(rows.get(study.id)?.pins).toHaveLength(1)
  );
  expect(rows.get(study.id)?.draft.choices.span).toBe("4");
});
