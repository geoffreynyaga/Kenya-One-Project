import { BREAK_CHORD, hasBreak, ROOT_CHORD, TIP_CHORD } from "./designFields";
import { readChoice, readNumber, toText, writeChoices } from "./fields";
import { judge, score, usedObjectives, OBJECTIVES } from "./objectives";
import { METHOD, SEED, variablesOf, type Variable } from "./searchFields";
import type { Draft } from "./study";

export const BUDGET = 600;
export const SHOWN = 12;
/** Shapes closer than this share of every range count as the same find. */
const ALIKE = 0.08;

export interface SearchSpec {
  draft: Draft;
  budget: number;
}

export interface Candidate {
  /** Place in the order tried. The current design is 0. */
  index: number;
  /** Wing dimensions as typed text, so a candidate can be entered exactly. */
  choices: Record<string, string>;
  /** Position in each range, from 0 to 1. */
  point: number[];
  values: number[];
  score: number;
}

export interface SearchState {
  tried: number;
  /** Reason to count, for designs that could not be ranked. */
  refused: Record<string, number>;
  ranked: number;
  baseline: { values: number[]; refusal: string | null };
  /** Best first, each a clearly different shape. */
  best: Candidate[];
  /** Indexes no ranked design beats on every objective in use. */
  unbeaten: { index: number; values: number[] }[];
}

/** A repeatable stream of numbers from 0 up to 1 (mulberry32). */
export function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) % 2 ** 32;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

export interface Trial {
  choices: Record<string, string>;
  point: number[];
  values: number[] | null;
  refusal: string | null;
  score: number | null;
}

/** Turns a point between the bounds into dimensions and judges them. */
export function tryPoint(
  draft: Draft,
  variables: Variable[],
  baseline: number[],
  point: number[]
): Trial {
  const choices = Object.fromEntries(
    variables.map(({ id, low, high }, axis) => [
      id,
      toText(low + point[axis] * (high - low)),
    ])
  );
  const next = writeChoices(draft, choices);
  const chords = [
    ROOT_CHORD,
    ...(hasBreak(draft) ? [BREAK_CHORD] : []),
    TIP_CHORD,
  ].map(({ id }) => Number(next.choices[id]));
  if (chords.some((chord, at) => at > 0 && chord > chords[at - 1]))
    return {
      choices,
      point,
      values: null,
      refusal: "Wing widens towards the tip",
      score: null,
    };
  const { values, refusal } = judge(next);
  return {
    choices,
    point,
    values,
    refusal,
    score: values && !refusal ? score(draft, baseline, values) : null,
  };
}

const alike = (a: number[], b: number[]) =>
  a.every((value, axis) => Math.abs(value - b[axis]) < ALIKE);

/** True when `a` is at least as good as `b` throughout and better once. */
function beats(draft: Draft, a: number[], b: number[]): boolean {
  const gains = usedObjectives(draft).map((objective) => {
    const at = OBJECTIVES.indexOf(objective);
    return objective.better * (a[at] - b[at]);
  });
  return gains.every((gain) => gain >= 0) && gains.some((gain) => gain > 0);
}

/** Adds one trial to the running result. */
export function record(
  draft: Draft,
  state: SearchState,
  trial: Trial
): SearchState {
  const index = state.tried + 1;
  const { choices, point, values, refusal, score: total } = trial;
  if (refusal || !values || total === null) {
    const reason = refusal ?? "Not ranked";
    return {
      ...state,
      tried: index,
      refused: {
        ...state.refused,
        [reason]: (state.refused[reason] ?? 0) + 1,
      },
    };
  }
  const found: Candidate = { index, choices, point, values, score: total };
  const rival = state.best.some(
    (item) => item.score >= total && alike(item.point, point)
  );
  const best = rival
    ? state.best
    : [
        ...state.best.filter((item) => !alike(item.point, point)),
        found,
      ]
        .sort((a, b) => b.score - a.score || a.index - b.index)
        .slice(0, SHOWN);
  const beaten = state.unbeaten.some((item) =>
    beats(draft, item.values, values)
  );
  const unbeaten = beaten
    ? state.unbeaten
    : [
        ...state.unbeaten.filter((item) => !beats(draft, values, item.values)),
        { index, values },
      ];
  return { ...state, tried: index, ranked: state.ranked + 1, best, unbeaten };
}

export const seedOf = (draft: Draft): number => {
  const seed = readNumber(draft, SEED);
  return seed.status === "ok" ? seed.value : 0;
};

/** Evenly spread random points between the bounds. */
function* sweep(
  draft: Draft,
  variables: Variable[],
  baseline: number[]
): Generator<Trial, void> {
  const random = randomFrom(seedOf(draft));
  for (;;)
    yield tryPoint(
      draft,
      variables,
      baseline,
      variables.map(() => random())
    );
}

/** Step length, crossover share and members per variable, as in Storn and Price. */
const STEP = 0.5;
const CROSSOVER = 0.9;
const MEMBERS_PER_VARIABLE = 5;

/** Folds a coordinate that stepped past a bound back inside. */
const reflect = (value: number): number => {
  if (value < 0) return -value;
  return value > 1 ? 2 - value : value;
};

/** A design that passes every check always replaces one that does not. */
const replaces = (next: Trial, current: Trial): boolean =>
  current.score === null || (next.score !== null && next.score >= current.score);

/**
 * Differential evolution (Storn and Price 1997, DE/rand/1/bin). Each new design
 * is one member moved along the difference between two others, then mixed with
 * the member it may replace. It begins with the same designs as the sweep.
 */
function* evolve(
  draft: Draft,
  variables: Variable[],
  baseline: number[]
): Generator<Trial, void> {
  const random = randomFrom(seedOf(draft));
  const members: Trial[] = [];
  const size = MEMBERS_PER_VARIABLE * variables.length;
  while (members.length < size) {
    const trial = tryPoint(
      draft,
      variables,
      baseline,
      variables.map(() => random())
    );
    members.push(trial);
    yield trial;
  }
  const pick = (except: number[]): number => {
    let at = Math.floor(random() * size);
    while (except.includes(at)) at = (at + 1) % size;
    return at;
  };
  for (let target = 0; ; target = (target + 1) % size) {
    const a = pick([target]);
    const b = pick([target, a]);
    const c = pick([target, a, b]);
    const forced = Math.floor(random() * variables.length);
    const point = members[target].point.map((own, axis) => {
      const crossed = random() < CROSSOVER || axis === forced;
      return crossed
        ? reflect(
            members[a].point[axis] +
              STEP * (members[b].point[axis] - members[c].point[axis])
          )
        : own;
    });
    const trial = tryPoint(draft, variables, baseline, point);
    if (replaces(trial, members[target])) members[target] = trial;
    yield trial;
  }
}

/**
 * Judges the current design and then one new design at a time until the budget
 * is spent, giving the running result after each. It depends on the spec alone,
 * so a replay repeats it exactly.
 */
export function* runSearch({
  draft,
  budget,
}: SearchSpec): Generator<SearchState, void> {
  const current = judge(draft);
  if (!current.values) return;
  let state: SearchState = {
    tried: 0,
    refused: {},
    ranked: 0,
    baseline: { values: current.values, refusal: current.refusal },
    best: [],
    unbeaten: [],
  };
  yield state;
  const variables = variablesOf(draft);
  const method = readChoice(draft, METHOD) === "evolution" ? evolve : sweep;
  const trials = method(draft, variables, current.values);
  while (state.tried < budget) {
    const { value } = trials.next();
    if (!value) return;
    state = record(draft, state, value);
    yield state;
  }
}

const keyWithout = (draft: Draft, skip: string[]): string =>
  JSON.stringify([
    Object.entries(draft.choices)
      .filter(([id]) => !skip.includes(id))
      .sort(([a], [b]) => (a < b ? -1 : 1)),
    [...draft.locked].sort(),
    [...draft.provisional].sort(),
  ]);

/**
 * What a result depends on. The searched dimensions are left out, so entering
 * a candidate does not turn its own result out of date.
 */
export const searchKey = (draft: Draft): string =>
  keyWithout(draft, [METHOD.id, ...variablesOf(draft).map(({ id }) => id)]);

/** Two searches started from the same design, bounds and repeat number. */
export const sameStart = (a: Draft, b: Draft): boolean =>
  keyWithout(a, [METHOD.id]) === keyWithout(b, [METHOD.id]);
