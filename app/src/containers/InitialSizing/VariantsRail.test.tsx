import { fireEvent, render, screen } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { useState } from "react";

import {
  committedStagesAtom,
  cruiseFractionAtom,
  designRangeKmAtom,
  mtowLbAtom,
  passengerCountAtom,
  pilotCountAtom,
  propEfficiencyCruiseAtom,
  quantityStatusesAtom,
} from "../../domain/atoms";
import { DEFAULT_METHOD, type MethodName, solvedMethods } from "./methods";
import type { ServerData } from "./types";
import { CarryForward, MethodList, type SizedMission } from "./VariantsRail";

/** Holds the chosen method, the way the sheet does. */
const Harness = ({
  data,
  mission,
}: {
  data: ServerData;
  mission: SizedMission;
}) => {
  const [chosen, setChosen] = useState<MethodName>(DEFAULT_METHOD);
  const methods = solvedMethods(data);

  return (
    <>
      <CarryForward
        data={data}
        methods={methods}
        chosen={chosen}
        mission={mission}
      />
      <MethodList methods={methods} chosen={chosen} onChoose={setChosen} />
    </>
  );
};

const SOLVE = {
  emptyWeightFraction: { raymer: 0.6, sadraey: 0.6 },
  fuelFraction: { raymer: 0.14, sadraey: 0.14 },
  cruiseFraction: 0.9,
  wtoYaxisRaymer: [],
  wtoYaxisGud: [],
  wtoYaxisRoskam: [],
  wtoYaxisSadraey: [],
};

const MISSION: SizedMission = {
  designRangeKm: 1000,
  passengerCount: 3,
  pilotCount: 1,
  propEfficiencyCruise: 0.8,
};

const renderRail = (
  data: Partial<ServerData>,
  store = createStore(),
  mission = MISSION
) => ({
  store,
  ...render(
    <Provider store={store}>
      <Harness data={{ ...SOLVE, ...data } as ServerData} mission={mission} />
    </Provider>
  ),
});

const rowFor = (name: string) =>
  screen.getByRole("button", { name: new RegExp(`^${name}`) });

test("a method that finds no weight is left out", () => {
  renderRail({
    raymerIntersect: [2798],
    gudmundssonIntersect: [],
    roskamIntersect: [],
    sadraeyIntersect: [],
  });

  expect(rowFor("Raymer")).toHaveTextContent("2,798 lb");
  expect(screen.queryByRole("button", { name: /^Roskam/ })).toBeNull();
});

const solved = {
  raymerIntersect: [2798],
  gudmundssonIntersect: [2673],
  roskamIntersect: [2771],
  sadraeyIntersect: [2883],
};

test("shows when the later sheets are sizing against a different weight", () => {
  const store = createStore();
  store.set(mtowLbAtom, 5850);
  renderRail(solved, store);

  expect(
    screen.getByRole("heading", { name: "Later sheets still use 5,850 lb" })
  ).toBeInTheDocument();
});

test("carrying forward writes the shared weight and commits the stage", () => {
  const store = createStore();
  store.set(mtowLbAtom, 5850);
  renderRail(solved, store);

  fireEvent.click(screen.getByRole("button", { name: "Use 2,798 lb" }));

  expect(store.get(mtowLbAtom)).toBe(2798);
  expect(store.get(committedStagesAtom).mtow).toBe(true);
  expect(
    screen.getByRole("heading", { name: "Later sheets use 2,798 lb" })
  ).toBeInTheDocument();
});

test("says nothing to do when the sheets already agree", () => {
  const store = createStore();
  store.set(mtowLbAtom, 2798);
  store.set(quantityStatusesAtom, {
    emptyWeightFraction: "confirmed",
    fuelFraction: "confirmed",
    cruiseFraction: "confirmed",
    designRangeKm: "confirmed",
    passengerCount: "confirmed",
    pilotCount: "confirmed",
    propEfficiencyCruise: "confirmed",
  });
  renderRail(solved, store);

  expect(
    screen.queryByRole("button", { name: /^Use/ })
  ).toBeNull();
  expect(
    screen.getByRole("heading", { name: "Later sheets use 2,798 lb" })
  ).toBeInTheDocument();
});

test("carrying forward publishes the solved cruise-only fraction", () => {
  const store = createStore();
  store.set(mtowLbAtom, 5850);
  renderRail({ ...solved, cruiseFraction: 0.925 }, store);

  fireEvent.click(screen.getByRole("button", { name: "Use 2,798 lb" }));

  expect(store.get(cruiseFractionAtom)).toBe(0.925);
  expect(store.get(quantityStatusesAtom).cruiseFraction).toBe("confirmed");
});

test("carrying forward publishes the mission choices with the solved weight", () => {
  const store = createStore();
  store.set(mtowLbAtom, 5850);
  renderRail(
    { ...solved, cruiseFraction: 0.925 },
    store,
    {
      designRangeKm: 1350,
      passengerCount: 5,
      pilotCount: 2,
      propEfficiencyCruise: 0.82,
    }
  );

  fireEvent.click(screen.getByRole("button", { name: "Use 2,798 lb" }));

  expect(store.get(designRangeKmAtom)).toBe(1350);
  expect(store.get(passengerCountAtom)).toBe(5);
  expect(store.get(pilotCountAtom)).toBe(2);
  expect(store.get(propEfficiencyCruiseAtom)).toBe(0.82);
});

test("picking another method promotes it and re-bases the deltas", () => {
  const store = createStore();
  store.set(mtowLbAtom, 2798);
  renderRail(solved, store);

  fireEvent.click(rowFor("Sadraey"));

  expect(rowFor("Sadraey")).toHaveAttribute("aria-pressed", "true");
  expect(rowFor("Raymer")).toHaveAttribute("aria-pressed", "false");
  // 2,798 against 2,883 rather than against itself.
  expect(rowFor("Raymer")).toHaveTextContent("−2.9%");
});

test("carrying forward carries the method the reader picked", () => {
  const store = createStore();
  store.set(mtowLbAtom, 2798);
  renderRail(solved, store);

  fireEvent.click(rowFor("Gudmundsson"));
  fireEvent.click(screen.getByRole("button", { name: "Use 2,673 lb" }));

  expect(store.get(mtowLbAtom)).toBe(2673);
  expect(store.get(committedStagesAtom).mtow).toBe(true);
});

test("going back restores the weight, its status and the stage", () => {
  const store = createStore();
  store.set(mtowLbAtom, 5850);
  const statuses = store.get(quantityStatusesAtom);
  renderRail(solved, store);

  fireEvent.click(screen.getByRole("button", { name: "Use 2,798 lb" }));
  fireEvent.click(screen.getByRole("button", { name: "Go back to 5,850 lb" }));

  expect(store.get(mtowLbAtom)).toBe(5850);
  expect(store.get(quantityStatusesAtom)).toEqual(statuses);
  expect(store.get(committedStagesAtom).mtow).toBe(false);
});
