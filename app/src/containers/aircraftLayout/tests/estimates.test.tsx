import { act, renderHook } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import type { ReactNode } from "react";
import * as a from "../../../domain/atoms";
import { landingGear } from "../../../domain/landingGear";
import { layoutInputsAtom } from "../../../domain/layoutInputs";
import { useLayout } from "../useLayout";

interface Design {
  type: string;
  mtow: number;
  loading: number;
  width: number;
  depth: number;
  leading: number;
  engines: number;
  engine: a.SelectedEngine;
  people: [number, number];
}
const single: Design = {
  type: "GA_Single",
  mtow: 2500,
  loading: 15,
  width: 4,
  depth: 5,
  leading: 1.9,
  engines: 1,
  engine: { number: 14, name: "IO-360-A4M", ratedHp: 180, rpm: 2700 },
  people: [1, 3],
};
const twin: Design = {
  type: "GA_Twin",
  mtow: 5200,
  loading: 26,
  width: 4.4,
  depth: 5.2,
  leading: 2.6,
  engines: 2,
  engine: { number: 4, name: "IO-540-D", ratedHp: 260, rpm: 2700 },
  people: [2, 4],
};
const turboprop: Design = {
  type: "Twin_Turboprop",
  mtow: 12500,
  loading: 41,
  width: 5.2,
  depth: 5.8,
  leading: 4.3,
  engines: 2,
  engine: { number: 21, name: "PT6A-42", ratedHp: 850, rpm: 2200 },
  people: [2, 7],
};

function open(design: Design) {
  const store = createStore();
  const { result } = renderHook(() => useLayout("estimates"), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    ),
  });
  act(() => {
    store.set(a.aircraftTypeAtom, design.type);
    store.set(a.mtowLbAtom, design.mtow);
    store.set(a.fuelFractionAtom, 0.15);
    store.set(a.aspectRatioAtom, 7.5);
    store.set(a.wingLoadingOverrideAtom, design.loading);
    store.set(a.taperRatioAtom, 0.6);
    store.set(a.wingIncidenceDegAtom, 1);
    store.set(a.thicknessToChordAtom, 0.14);
    store.set(a.sweepQuarterChordDegAtom, 0);
    store.set(a.wingDihedralDegAtom, 3);
    store.set(a.wingTwistDegAtom, -2);
    store.set(a.pilotCountAtom, design.people[0]);
    store.set(a.passengerCountAtom, design.people[1]);
    store.set(a.engineCountAtom, design.engines);
    store.set(a.selectedEngineAtom, design.engine);
    store.set(a.hubDiameterRatioAtom, 0.13);
    store.set(a.committedStagesAtom, (now) => ({ ...now, sref: true }));
    store.set(layoutInputsAtom, {
      wFuselageFt: design.width,
      dFsFt: design.depth,
      leDistanceM: design.leading,
    });
  });
  const part = (id: string) => result.current.sections.find((s) => s.id === id)!;
  const field = (id: string, key: string) =>
    part(id).fields.find((f) => f.id === key)!;
  return { store, result, part, field };
}

test.each([single, twin, turboprop])(
  "every part of a $type is drawn from estimates that wait to be confirmed",
  (design) => {
    const { result } = open(design);
    expect(result.current.sections.filter((s) => !s.ready)).toEqual([]);
    for (const { fields } of result.current.sections)
      for (const item of fields)
        expect(item.estimate).toBe(!item.hint.startsWith("Optional"));
    expect(result.current.warnings).toEqual([]);
  }
);

test("estimated gear meets the tipback, overturn and nose load limits", () => {
  for (const design of [single, twin, turboprop]) {
    const { result } = open(design);
    const { gear, wing } = result.current.scene;
    const mean = (wing!.reach * (1 + 2 * wing!.taper)) / (3 * (1 + wing!.taper));
    const cg =
      wing!.x +
      wing!.root / 4 +
      mean * Math.tan((wing!.sweep * Math.PI) / 180);
    const checked = landingGear({
      layout: "tricycle",
      weightLb: design.mtow,
      mainOffsetFt: gear!.main - cg,
      auxiliaryOffsetFt: cg - gear!.nose,
      cgHeightFt: gear!.diameter / 2 - gear!.axle,
      trackFt: gear!.track,
      brakingG: 0,
      requiredPitchDeg: 14.9,
      maxTurnoverDeg: 63.1,
    });
    expect(checked.pitchClearance).toBe(true);
    expect(checked.turnoverOk).toBe(true);
    expect(checked.auxiliaryFraction).toBeGreaterThan(0.08);
    expect(checked.auxiliaryFraction).toBeLessThanOrEqual(0.201);
  }
});

test("wing tanks hold the mission fuel", () => {
  const { store, result } = open(single);
  const litres = store.get(a.fuelGallonsAtom) * 3.785411784;
  const volume = result.current.scene.tanks!.reduce(
    (sum, { size: [l, h, w] }) => sum + l * h * w * 1000,
    0
  );
  expect(volume).toBeGreaterThanOrEqual(litres);
  expect(volume).toBeLessThan(litres * 1.15);
});

test("estimates follow the design until a value is confirmed or typed", () => {
  const { store, result, field } = open(single);
  const before = field("tail", "x").value;
  act(() => store.set(layoutInputsAtom, (now) => ({ ...now, leDistanceM: 2.2 })));
  expect(Number(field("tail", "x").value)).toBeCloseTo(Number(before) + 0.3, 2);

  const held = field("tail", "x").value;
  act(() => field("tail", "x").set(held));
  act(() => store.set(layoutInputsAtom, (now) => ({ ...now, leDistanceM: 1.9 })));
  expect(field("tail", "x")).toMatchObject({ value: held, estimate: false });

  act(() => field("tail", "x").set(""));
  expect(result.current.scene.tail).toBeUndefined();
  act(() => field("tail", "x").restore!());
  expect(field("tail", "x")).toMatchObject({ value: before, estimate: true });
});

test("a turbofan gets no piston engine or propeller estimate", () => {
  const { result, field } = open({
    ...twin,
    type: "Jet_Transport",
    engine: { number: 26, name: "FJ44-4A", ratedHp: 0, rpm: 0 },
  });
  expect(field("engines", "FJ44-4ALength").value).toBe("");
  expect(result.current.scene.engines).toBeUndefined();
  expect(result.current.scene.prop).toBeUndefined();
  expect(result.current.scene.gear).toBeDefined();
});
