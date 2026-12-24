import { render, screen } from "@testing-library/react";
import { Provider, createStore } from "jotai";

import {
  aspectRatioAtom,
  clMaxAtom,
  meanChordMAtom,
  mtowLbAtom,
  stallSpeedKcasAtom,
  wingLoadingOverrideAtom,
  wingspanMAtom,
} from "../../domain/atoms";
import { ribCount } from "../../domain/layoutInputs";
import WingStructural from "./WingStructural";

const renderSheet = (store = createStore()) => {
  render(
    <Provider store={store}>
      <WingStructural />
    </Provider>
  );
  return store;
};

describe("WingStructural real design span and rib count", () => {
  it("uses confirmed design span and mean chord when wing planform is confirmed", () => {
    const store = createStore();
    store.set(mtowLbAtom, 3600);
    store.set(aspectRatioAtom, 10.4);
    store.set(wingLoadingOverrideAtom, 20);

    const expectedSpanM = store.get(wingspanMAtom);
    const expectedMeanChordM = store.get(meanChordMAtom);
    const expectedRibs = ribCount(expectedSpanM, expectedMeanChordM);
    expect(expectedRibs).toBe(11);

    renderSheet(store);

    const spanInput = document.querySelector("#str-spanM") as HTMLInputElement;
    const chordInput = document.querySelector(
      "#str-meanChordM"
    ) as HTMLInputElement;

    expect(Number(spanInput.value)).toBeCloseTo(expectedSpanM, 3);
    expect(Number(chordInput.value)).toBeCloseTo(expectedMeanChordM, 3);
    expect(screen.getByText(`Ribs · ${expectedRibs}`)).toBeVisible();
  });

  it("also accepts a stall-limit wing loading when clMax and stallSpeedKcas are confirmed", () => {
    const store = createStore();
    store.set(mtowLbAtom, 2400);
    store.set(aspectRatioAtom, 6.4);
    store.set(clMaxAtom, 1.6);
    store.set(stallSpeedKcasAtom, 52);

    const expectedRibs = ribCount(
      store.get(wingspanMAtom),
      store.get(meanChordMAtom)
    );
    expect(expectedRibs).toBe(7);

    renderSheet(store);

    expect(screen.getByText(`Ribs · ${expectedRibs}`)).toBeVisible();
  });

  it("does not substitute unconfirmed provisional planform values", () => {
    const store = createStore();
    // Only MTOW confirmed; aspectRatio and wing loading are still provisional.
    store.set(mtowLbAtom, 2400);

    renderSheet(store);

    // Falls back to the sheet's existing default (8 ribs) rather than an
    // unconfirmed provisional design planform.
    expect(screen.getByText("Ribs · 8")).toBeVisible();
  });
});
