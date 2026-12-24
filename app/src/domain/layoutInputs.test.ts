import { createStore } from "jotai";

import {
  clearLayoutInputsAtom,
  DRAG_LAYOUT_INPUT_KEYS,
  LAYOUT_INPUT_KEYS,
  layoutInputsAtom,
  parseLayoutInputText,
  ribCount,
  sanitizeLayoutInputs,
  setLayoutInputAtom,
  WEIGHTS_LAYOUT_INPUT_KEYS,
} from "./layoutInputs";

describe("layoutInputs domain module", () => {
  it("starts empty and ignores legacy fallback views in storage", () => {
    window.localStorage.setItem(
      "kenya-one:weights:view",
      JSON.stringify({
        geometry: {
          wFuselageFt: 3.75,
          dFsFt: 5,
          lMainGearIn: 31.5,
          lNoseGearIn: 31.5,
          leDistanceM: 2.6,
          nTanks: 2,
        },
        openSections: ["geometry"],
      })
    );
    window.localStorage.setItem(
      "kenya-one:drag:view",
      JSON.stringify({
        inputs: { tyreWidthIn: 8, tyreDiameterIn: 18 },
        openSections: ["wetted"],
      })
    );

    const store = createStore();
    expect(store.get(layoutInputsAtom)).toEqual({});
  });

  it("validates blank text and physical constraints with Zod", () => {
    for (const key of LAYOUT_INPUT_KEYS) {
      expect(parseLayoutInputText(key, "")).toEqual({
        ok: false,
        error: "Enter a number.",
      });
      expect(parseLayoutInputText(key, "   ")).toEqual({
        ok: false,
        error: "Enter a number.",
      });
      expect(parseLayoutInputText(key, "abc").ok).toBe(false);
      expect(parseLayoutInputText(key, "Infinity").ok).toBe(false);
    }

    // Positive dimensions must be > 0.
    for (const key of [
      "wFuselageFt",
      "dFsFt",
      "lMainGearIn",
      "lNoseGearIn",
      "tyreWidthIn",
      "tyreDiameterIn",
    ] as const) {
      expect(parseLayoutInputText(key, "0").ok).toBe(false);
      expect(parseLayoutInputText(key, "-1").ok).toBe(false);
      expect(parseLayoutInputText(key, "4.25")).toEqual({
        ok: true,
        value: 4.25,
      });
    }

    // Leading edge datum allows 0 (at nose) but rejects negative values.
    expect(parseLayoutInputText("leDistanceM", "0")).toEqual({
      ok: true,
      value: 0,
    });
    expect(parseLayoutInputText("leDistanceM", "-0.1").ok).toBe(false);

    // Tank count must be a positive integer.
    expect(parseLayoutInputText("nTanks", "0").ok).toBe(false);
    expect(parseLayoutInputText("nTanks", "-2").ok).toBe(false);
    expect(parseLayoutInputText("nTanks", "2.5").ok).toBe(false);
    expect(parseLayoutInputText("nTanks", "2")).toEqual({
      ok: true,
      value: 2,
    });
  });

  it("omits unknown, invalid, or non-numeric entries from layoutInputsAtom", () => {
    window.localStorage.setItem(
      "design:layoutInputs:v1",
      JSON.stringify({
        wFuselageFt: 4.5,
        dFsFt: -2,
        lMainGearIn: 0,
        lNoseGearIn: 24,
        leDistanceM: 0,
        nTanks: 1.5,
        tyreWidthIn: "8",
        tyreDiameterIn: 16,
        unknownKey: 99,
      })
    );

    const store = createStore();
    const unsub = store.sub(layoutInputsAtom, () => {});
    try {
      expect(store.get(layoutInputsAtom)).toEqual({
        wFuselageFt: 4.5,
        lNoseGearIn: 24,
        leDistanceM: 0,
        tyreDiameterIn: 16,
      });
    } finally {
      unsub();
    }

    expect(sanitizeLayoutInputs(null)).toEqual({});
    expect(sanitizeLayoutInputs([1, 2, 3])).toEqual({});
  });

  it("sets, invalidates, and clears keys via the shared atoms", () => {
    const store = createStore();

    store.set(setLayoutInputAtom, { key: "wFuselageFt", value: 4.1 });
    store.set(setLayoutInputAtom, { key: "tyreWidthIn", value: 6.5 });
    store.set(setLayoutInputAtom, { key: "nTanks", value: 2 });

    expect(store.get(layoutInputsAtom)).toEqual({
      wFuselageFt: 4.1,
      tyreWidthIn: 6.5,
      nTanks: 2,
    });

    // Clearing or writing an invalid value removes the key.
    store.set(setLayoutInputAtom, { key: "wFuselageFt", value: null });
    store.set(setLayoutInputAtom, { key: "nTanks", value: 0 });
    expect(store.get(layoutInputsAtom)).toEqual({ tyreWidthIn: 6.5 });

    // Bulk setting through layoutInputsAtom sanitizes as well.
    store.set(layoutInputsAtom, {
      wFuselageFt: 3.9,
      dFsFt: 4.8,
      tyreWidthIn: 6.5,
      tyreDiameterIn: -1,
    });
    expect(store.get(layoutInputsAtom)).toEqual({
      wFuselageFt: 3.9,
      dFsFt: 4.8,
      tyreWidthIn: 6.5,
    });

    // Clearing weights keys leaves drag keys intact.
    store.set(clearLayoutInputsAtom, WEIGHTS_LAYOUT_INPUT_KEYS);
    expect(store.get(layoutInputsAtom)).toEqual({ tyreWidthIn: 6.5 });

    store.set(clearLayoutInputsAtom, DRAG_LAYOUT_INPUT_KEYS);
    expect(store.get(layoutInputsAtom)).toEqual({});
  });

  it("computes rib count using the extracted Structure rule", () => {
    // Workbook Wing Structural I27 parity case: 13.66818185 / 1.75233100 = 7.8 -> 8 ribs.
    expect(ribCount(13.668181850306434, 1.7523310064495428)).toBe(8);
    expect(ribCount(10.5, 1.0)).toBe(11);
    expect(ribCount(6.0, 1.0)).toBe(7);

    // Invalid dimensions return 0 rather than NaN or Infinity.
    expect(ribCount(0, 1.5)).toBe(0);
    expect(ribCount(10, 0)).toBe(0);
    expect(ribCount(-10, 1.5)).toBe(0);
    expect(ribCount(Number.NaN, 1.5)).toBe(0);
  });
});
