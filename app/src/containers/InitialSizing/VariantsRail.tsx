/*
 * MIT License
 *
 * Copyright (c) 2020 KENYA ONE PROJECT
 */

import { useAtomValue, useStore } from "jotai";
import { useState } from "react";

import type { WeightMethod } from "../../components/chart/WeightChart";
import { QUIET_BUTTON } from "../../components/sheet/quietButton";
import { Attention } from "../../components/sheet/SheetFrame";
import {
  aspectRatioAtom,
  cargoPayloadLbAtom,
  committedStagesAtom,
  cruiseAltitudeFtAtom,
  cruiseFractionAtom,
  cruiseSfcAtom,
  cruiseSpeedKnotsAtom,
  designRangeKmAtom,
  emptyWeightFractionAtom,
  fuelFractionAtom,
  mtowLbAtom,
  passengerCountAtom,
  pilotCountAtom,
  propEfficiencyCruiseAtom,
  quantityStatusesAtom,
  sharedNumericQuantity,
} from "../../domain/atoms";
import type { MethodName } from "./methods";
import type { ServerData } from "./types";

const pounds = (value: number) =>
  `${Math.round(value).toLocaleString("en-US")} lb`;

/** Everything a chosen weight settles for later sheets. */
const SETTLED = {
  emptyWeightFraction: emptyWeightFractionAtom,
  fuelFraction: fuelFractionAtom,
  cruiseFraction: cruiseFractionAtom,
  designRangeKm: designRangeKmAtom,
  passengerCount: passengerCountAtom,
  pilotCount: pilotCountAtom,
  propEfficiencyCruise: propEfficiencyCruiseAtom,
  cargoPayloadLb: cargoPayloadLbAtom,
  cruiseAltitudeFt: cruiseAltitudeFtAtom,
  aspectRatio: aspectRatioAtom,
  cruiseSpeedKnots: cruiseSpeedKnotsAtom,
  cruiseSfc: cruiseSfcAtom,
};

type Settled = Partial<Record<keyof typeof SETTLED, number>>;

export interface SizedMission {
  designRangeKm: number;
  passengerCount: number;
  pilotCount: number;
  propEfficiencyCruise: number;
  cargoPayloadLb?: number;
  cruiseAltitudeFt?: number;
  aspectRatio?: number;
  cruiseSpeedKnots?: number;
  cruiseSfc?: number;
}

/**
 * Hands the chosen weight, and the fractions and mission behind it, to later
 * sheets. Says what they use now, so a difference is never silent.
 */
export function CarryForward({
  data,
  methods,
  chosen,
  mission,
}: {
  data: Pick<
    ServerData,
    "emptyWeightFraction" | "fuelFraction" | "cruiseFraction"
  >;
  methods: readonly WeightMethod[];
  chosen: MethodName;
  mission?: SizedMission;
}) {
  const store = useStore();
  const carried = useAtomValue(mtowLbAtom);
  const statuses = useAtomValue(quantityStatusesAtom);
  const [undo, setUndo] = useState<{ weight: number; run: () => void }>();
  const weight = methods.find(({ name }) => name === chosen)?.weight;
  if (weight === undefined) return null;

  // A pound either way is rounding.
  const differs = Math.abs(weight - carried) > 1;
  const requiredKeys: (keyof typeof SETTLED)[] = [
    "emptyWeightFraction",
    "fuelFraction",
    "cruiseFraction",
    "designRangeKm",
    "passengerCount",
    "pilotCount",
    "propEfficiencyCruise",
  ];
  const unsettled = requiredKeys.some(
    (key) => sharedNumericQuantity(statuses, key, 0).status !== "confirmed"
  );

  const settle = () => {
    const before = {
      weight: carried,
      values: Object.values(SETTLED).map((shared) => store.get(shared)),
      statuses,
      committed: store.get(committedStagesAtom),
    };
    const method = chosen.toLowerCase();
    const settled: Settled = {
      emptyWeightFraction: data.emptyWeightFraction?.[method],
      fuelFraction: data.fuelFraction?.[method],
      cruiseFraction: data.cruiseFraction,
      ...mission,
    };
    store.set(mtowLbAtom, weight);
    for (const [key, value] of Object.entries(settled))
      if (value !== undefined)
        store.set(SETTLED[key as keyof typeof SETTLED], value);
    store.set(committedStagesAtom, (now) => ({ ...now, mtow: true }));
    setUndo({
      weight: before.weight,
      run: () => {
        store.set(mtowLbAtom, before.weight);
        Object.values(SETTLED).forEach((shared, i) =>
          store.set(shared, before.values[i])
        );
        // Last, because writing a value confirms it.
        store.set(quantityStatusesAtom, before.statuses);
        store.set(committedStagesAtom, before.committed);
        setUndo(undefined);
      },
    });
  };

  if (differs || unsettled)
    return (
      <Attention
        title={
          differs
            ? `Later sheets still use ${pounds(carried)}`
            : "Later sheets wait for this mission"
        }
        action={`Use ${pounds(weight)}`}
        onAction={settle}
      >
        This sheet now gives {pounds(weight)} by {chosen}.
      </Attention>
    );
  return (
    <div className="px-5 py-[18px]">
      <h2 className="m-0 text-[16px] font-semibold text-ink">
        Later sheets use {pounds(carried)}
      </h2>
      {undo ? (
        <button
          type="button"
          className={`${QUIET_BUTTON} mt-3`}
          onClick={undo.run}
        >
          {Math.abs(undo.weight - carried) > 1
            ? `Go back to ${pounds(undo.weight)}`
            : "Undo"}
        </button>
      ) : null}
    </div>
  );
}

/** Each method's weight. Choosing one makes it the design's own. */
export function MethodList({
  methods,
  chosen,
  onChoose,
}: {
  methods: readonly (WeightMethod & { name: MethodName })[];
  chosen: MethodName;
  onChoose: (method: MethodName) => void;
}) {
  const own = methods.find(({ name }) => name === chosen)?.weight;
  const difference = (weight: number) => {
    if (!own) return null;
    const percent = ((weight - own) / own) * 100;
    return `${percent < 0 ? "−" : "+"}${Math.abs(percent).toFixed(1)}%`;
  };
  return (
    <section aria-label="Methods" className="px-3 pb-3 pt-[18px]">
      <h2 className="m-0 px-2 pb-1 text-[16px] font-semibold text-ink">
        Takeoff weight
      </h2>
      {[...methods]
        .sort((a, b) => a.weight - b.weight)
        .map(({ name, weight }) => (
          <button
            key={name}
            type="button"
            aria-pressed={name === chosen}
            onClick={() => onChoose(name)}
            className={`grid min-h-[37px] w-full grid-cols-[1fr_auto_74px] items-center gap-3 rounded-md px-2 text-left text-ink hover:bg-studio-fill focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink ${
              name === chosen ? "font-semibold" : ""
            }`}
          >
            {name}
            <span className="text-small font-normal text-ink-muted">
              {name === chosen ? null : difference(weight)}
            </span>
            <span className="text-right font-semibold">{pounds(weight)}</span>
          </button>
        ))}
    </section>
  );
}
