import { fireEvent, render, screen } from "@testing-library/react";
import { Provider, createStore } from "jotai";

import { layoutInputsAtom } from "../../../domain/layoutInputs";
import DetailedWeights from "../DetailedWeights";

const renderSheet = (store = createStore()) => {
  render(
    <Provider store={store}>
      <DetailedWeights />
    </Provider>
  );
  return store;
};

describe("DetailedWeights shared layout inputs", () => {
  it("keeps legacy fallback geometry seeds out of layoutInputsAtom until entered or confirmed", () => {
    const store = renderSheet();
    expect(store.get(layoutInputsAtom)).toEqual({});
  });

  it("publishes explicit entries to layoutInputsAtom and feeds them into live calculations", () => {
    const store = renderSheet();

    const widthInput = document.querySelector(
      "#weights-wFuselageFt"
    ) as HTMLInputElement;
    const depthInput = document.querySelector(
      "#weights-dFsFt"
    ) as HTMLInputElement;
    const mainGearInput = document.querySelector(
      "#weights-lMainGearIn"
    ) as HTMLInputElement;
    const noseGearInput = document.querySelector(
      "#weights-lNoseGearIn"
    ) as HTMLInputElement;
    const leInput = document.querySelector(
      "#weights-leDistanceM"
    ) as HTMLInputElement;
    const tanksInput = document.querySelector(
      "#weights-nTanks"
    ) as HTMLInputElement;

    const beforeText = document.body.textContent ?? "";

    fireEvent.change(widthInput, { target: { value: "5.2" } });
    fireEvent.change(depthInput, { target: { value: "5.8" } });
    fireEvent.change(mainGearInput, { target: { value: "36" } });
    fireEvent.change(noseGearInput, { target: { value: "28" } });
    fireEvent.change(leInput, { target: { value: "3.1" } });
    fireEvent.change(tanksInput, { target: { value: "4" } });

    expect(store.get(layoutInputsAtom)).toEqual({
      wFuselageFt: 5.2,
      dFsFt: 5.8,
      lMainGearIn: 36,
      lNoseGearIn: 28,
      leDistanceM: 3.1,
      nTanks: 4,
    });

    const afterText = document.body.textContent ?? "";
    expect(afterText).not.toEqual(beforeText);
  });

  it("resolves a field on explicit confirmation and invalidates on clear or invalid entry", () => {
    const store = renderSheet();

    fireEvent.click(
      screen.getByRole("button", { name: "Confirm Fuselage width" })
    );
    expect(store.get(layoutInputsAtom)).toEqual({ wFuselageFt: 3.75 });

    const widthInput = document.querySelector(
      "#weights-wFuselageFt"
    ) as HTMLInputElement;

    // Clearing invalidates the shared entry and shows a Zod error.
    fireEvent.change(widthInput, { target: { value: "" } });
    fireEvent.blur(widthInput);
    expect(store.get(layoutInputsAtom)).toEqual({});
    expect(widthInput.value).toBe("");
    expect(screen.getByText("Enter a number.")).toBeVisible();

    // Non-integer tank count is rejected by Zod and stays absent.
    const tanksInput = document.querySelector(
      "#weights-nTanks"
    ) as HTMLInputElement;
    fireEvent.change(tanksInput, { target: { value: "2.5" } });
    expect(store.get(layoutInputsAtom)).toEqual({});
    expect(screen.getByText("Enter a whole number.")).toBeVisible();
  });

  it("uses pre-confirmed layoutInputsAtom values and resets only weights keys", () => {
    const store = createStore();
    store.set(layoutInputsAtom, {
      wFuselageFt: 4.8,
      tyreWidthIn: 7,
    });

    renderSheet(store);

    const widthInput = document.querySelector(
      "#weights-wFuselageFt"
    ) as HTMLInputElement;
    expect(widthInput.value).toBe("4.8");
    expect(
      screen.queryByRole("button", { name: "Confirm Fuselage width" })
    ).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Reset geometry" }));
    expect(store.get(layoutInputsAtom)).toEqual({ tyreWidthIn: 7 });
  });
});
