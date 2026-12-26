import { atom } from "jotai";
import { atomWithStorage, createJSONStorage } from "jotai/utils";
import { z } from "zod";
import {
  aspectRatioAtom,
  clMaxAtom,
  followsProject,
  mtowLbAtom,
  quantityStatusesAtom,
  stallSpeedKcasAtom,
  wingLoadingOverrideAtom,
  wingspanMAtom,
  meanChordMAtom,
  rootChordFtAtom,
  taperRatioAtom,
  wingAreaM2Atom,
} from "./atoms";
import { M_PER_FT } from "./constants";

export const WEIGHTS_LAYOUT_INPUT_KEYS = [
  "wFuselageFt",
  "dFsFt",
  "lMainGearIn",
  "lNoseGearIn",
  "leDistanceM",
  "nTanks",
] as const;

export const DRAG_LAYOUT_INPUT_KEYS = [
  "tyreWidthIn",
  "tyreDiameterIn",
] as const;

export const LAYOUT_INPUT_KEYS = [
  ...WEIGHTS_LAYOUT_INPUT_KEYS,
  ...DRAG_LAYOUT_INPUT_KEYS,
] as const;

export type WeightsLayoutInputKey = (typeof WEIGHTS_LAYOUT_INPUT_KEYS)[number];
export type DragLayoutInputKey = (typeof DRAG_LAYOUT_INPUT_KEYS)[number];
export type LayoutInputKey = (typeof LAYOUT_INPUT_KEYS)[number];

export type LayoutInputs = Partial<Record<LayoutInputKey, number>>;

const positiveFinite = z
  .number()
  .finite("Enter a number.")
  .positive("Must be greater than zero.");

const nonnegativeFinite = z
  .number()
  .finite("Enter a number.")
  .nonnegative("Cannot be negative.");

const positiveInteger = z
  .number()
  .finite("Enter a number.")
  .int("Enter a whole number.")
  .positive("Must be at least 1.");

export const layoutInputValueSchemas = {
  wFuselageFt: positiveFinite,
  dFsFt: positiveFinite,
  lMainGearIn: positiveFinite,
  lNoseGearIn: positiveFinite,
  leDistanceM: nonnegativeFinite,
  nTanks: positiveInteger,
  tyreWidthIn: positiveFinite,
  tyreDiameterIn: positiveFinite,
} as const satisfies Record<LayoutInputKey, z.ZodType<number, number>>;

const numericText = (schema: z.ZodType<number, number>) =>
  z
    .string()
    .trim()
    .min(1, "Enter a number.")
    .transform((raw, context) => {
      const value = Number(raw);
      if (!Number.isFinite(value)) {
        context.addIssue({ code: "custom", message: "Enter a number." });
        return z.NEVER;
      }
      return value;
    })
    .pipe(schema);

export const layoutInputTextSchemas = {
  wFuselageFt: numericText(layoutInputValueSchemas.wFuselageFt),
  dFsFt: numericText(layoutInputValueSchemas.dFsFt),
  lMainGearIn: numericText(layoutInputValueSchemas.lMainGearIn),
  lNoseGearIn: numericText(layoutInputValueSchemas.lNoseGearIn),
  leDistanceM: numericText(layoutInputValueSchemas.leDistanceM),
  nTanks: numericText(layoutInputValueSchemas.nTanks),
  tyreWidthIn: numericText(layoutInputValueSchemas.tyreWidthIn),
  tyreDiameterIn: numericText(layoutInputValueSchemas.tyreDiameterIn),
} as const satisfies Record<LayoutInputKey, z.ZodType<number, string>>;

export const layoutInputsSchema = z.object({
  wFuselageFt: layoutInputValueSchemas.wFuselageFt.optional(),
  dFsFt: layoutInputValueSchemas.dFsFt.optional(),
  lMainGearIn: layoutInputValueSchemas.lMainGearIn.optional(),
  lNoseGearIn: layoutInputValueSchemas.lNoseGearIn.optional(),
  leDistanceM: layoutInputValueSchemas.leDistanceM.optional(),
  nTanks: layoutInputValueSchemas.nTanks.optional(),
  tyreWidthIn: layoutInputValueSchemas.tyreWidthIn.optional(),
  tyreDiameterIn: layoutInputValueSchemas.tyreDiameterIn.optional(),
});

export type LayoutInputParseResult =
  | { ok: true; value: number }
  | { ok: false; error: string };

export function parseLayoutInputText(
  key: LayoutInputKey,
  raw: string
): LayoutInputParseResult {
  const parsed = layoutInputTextSchemas[key].safeParse(raw);
  if (parsed.success) {
    return { ok: true, value: parsed.data };
  }
  return {
    ok: false,
    error: parsed.error.issues[0]?.message ?? "Enter a valid number.",
  };
}

/**
 * Keeps only recognized keys whose values satisfy their physical Zod schemas.
 * Missing, unconfirmed, non-numeric, or out-of-domain entries are omitted.
 */
export function sanitizeLayoutInputs(raw: unknown): LayoutInputs {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const source = raw as Record<string, unknown>;
  const clean: LayoutInputs = {};
  for (const key of LAYOUT_INPUT_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(source, key)) continue;
    const parsed = layoutInputValueSchemas[key].safeParse(source[key]);
    if (parsed.success) {
      clean[key] = parsed.data;
    }
  }
  return clean;
}

export function isWeightsLayoutInputKey(
  key: string
): key is WeightsLayoutInputKey {
  return (WEIGHTS_LAYOUT_INPUT_KEYS as readonly string[]).includes(key);
}

export function isDragLayoutInputKey(key: string): key is DragLayoutInputKey {
  return (DRAG_LAYOUT_INPUT_KEYS as readonly string[]).includes(key);
}

const baseStorage = createJSONStorage<LayoutInputs>();

const layoutInputsStorage = {
  ...baseStorage,
  getItem: (key: string, initialValue: LayoutInputs) =>
    sanitizeLayoutInputs(baseStorage.getItem(key, initialValue)),
  setItem: (key: string, newValue: LayoutInputs) =>
    baseStorage.setItem(key, sanitizeLayoutInputs(newValue)),
};

const STORAGE_KEY = "design:layoutInputs:v1";

const storedLayoutInputsAtom = followsProject(
  STORAGE_KEY,
  atomWithStorage<LayoutInputs>(STORAGE_KEY, {}, layoutInputsStorage, {
    getOnInit: true,
  })
);

/**
 * User-confirmed dimensions shared from Component weights and Drag analysis to
 * the 3D aircraft layout. Keys are absent until explicitly entered or confirmed
 * with a physically valid value.
 */
export const layoutInputsAtom = atom(
  (get): LayoutInputs => sanitizeLayoutInputs(get(storedLayoutInputsAtom)),
  (
    get,
    set,
    update: LayoutInputs | ((current: LayoutInputs) => LayoutInputs)
  ) => {
    const current = sanitizeLayoutInputs(get(storedLayoutInputsAtom));
    const next = typeof update === "function" ? update(current) : update;
    set(storedLayoutInputsAtom, sanitizeLayoutInputs(next));
  }
);

export const setLayoutInputAtom = atom(
  null,
  (
    get,
    set,
    { key, value }: { key: LayoutInputKey; value: number | null | undefined }
  ) => {
    const current = get(layoutInputsAtom);
    const next: LayoutInputs = { ...current };
    const parsed = layoutInputValueSchemas[key].safeParse(value);
    if (parsed.success) {
      next[key] = parsed.data;
    } else {
      delete next[key];
    }
    set(storedLayoutInputsAtom, next);
  }
);

export const clearLayoutInputsAtom = atom(
  null,
  (get, set, keys: readonly LayoutInputKey[]) => {
    const current = get(layoutInputsAtom);
    const next: LayoutInputs = { ...current };
    let changed = false;
    for (const key of keys) {
      if (key in next) {
        delete next[key];
        changed = true;
      }
    }
    if (changed) {
      set(storedLayoutInputsAtom, next);
    }
  }
);

/**
 * Integer span-to-mean-chord ratio plus one root rib (Wing Structural I27).
 * Shared between Structure and the 3D aircraft layout so both report the same
 * rib count for a given wing planform.
 */
export function ribCount(spanM: number, meanChordM: number): number {
  if (
    !Number.isFinite(spanM) ||
    !Number.isFinite(meanChordM) ||
    spanM <= 0 ||
    meanChordM <= 0
  ) {
    return 0;
  }
  return Math.trunc(spanM / meanChordM) + 1;
}

// The chosen loading supersedes the stall-limit calculation. In particular,
// do not read the latter's provisional stall speed as a resolved input.
export const resolvedPlanformAtom = atom((get) => {
  const status = get(quantityStatusesAtom);
  const loading = get(wingLoadingOverrideAtom);
  if (
    status.mtowLb !== "confirmed" ||
    status.aspectRatio !== "confirmed" ||
    !positiveFinite.safeParse(get(mtowLbAtom)).success ||
    !positiveFinite.safeParse(get(aspectRatioAtom)).success
  )
    return null;
  if (loading === null) {
    if (
      status.clMax !== "confirmed" ||
      status.stallSpeedKcas !== "confirmed" ||
      !positiveFinite.safeParse(get(clMaxAtom)).success ||
      !positiveFinite.safeParse(get(stallSpeedKcasAtom)).success
    )
      return null;
  } else if (!positiveFinite.safeParse(loading).success) return null;
  const span = get(wingspanMAtom),
    mean = get(meanChordMAtom);
  if (
    !positiveFinite.safeParse(span).success ||
    !positiveFinite.safeParse(mean).success
  )
    return null;
  const root =
    status.taperRatio === "confirmed" &&
    positiveFinite.safeParse(get(taperRatioAtom)).success
      ? get(rootChordFtAtom) * M_PER_FT
      : null;
  return {
    span,
    mean,
    root,
    area: get(wingAreaM2Atom),
    aspect: get(aspectRatioAtom),
  };
});
