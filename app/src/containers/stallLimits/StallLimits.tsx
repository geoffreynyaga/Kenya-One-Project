/*
 * The constraint diagram read against stall speed, after Gudmundsson §3.2.2:
 * a wing loading can meet every performance requirement and still stall too
 * fast to certify.
 *
 * Stall speed and wing loading are the Wing area sheet's own atoms, edited in
 * place. The required CL max is never written to `clMaxAtom`: that atom is what
 * the wing achieves, and it feeds the wing loading this sheet reads.
 */

import { useAtom, useAtomValue } from "jotai";
import { useMemo, useState } from "react";

import { SheetChart } from "../../components/chart/SheetChart";
import { DataTable } from "../../components/sheet/DataTable";
import { CarriedRow, EntryRow, ResetButton } from "../../components/sheet/EntryRow";
import { Folded } from "../../components/sheet/Folded";
import type { HintSpec } from "../../components/sheet/Hint";
import { Figure, Panel } from "../../components/sheet/Panel";
import { SheetFrame } from "../../components/sheet/SheetFrame";
import {
  clMaxAtom,
  powerRequiredHpAtom,
  quantityStatusesAtom,
  stallLimitWingLoadingAtom,
  stallSpeedKcasAtom,
  wingLoadingOverrideAtom,
} from "../../domain/atoms";
import { liftCoefficientForStallSpeed } from "../../domain/missionUtils";
import {
  deriveMission,
  missionCurves,
  missionVerdict,
} from "../performanceConstraints/missionCompute";
import { useMissionSheet } from "../performanceConstraints/usePerformanceSheet";
import { StallLimitTable } from "./StallLimitTable";

const formatNumber = (value: number, digits = 2) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(
    value
  );

/** Stall speeds set by regulation, which Gudmundsson draws on Fig. 3-5. */
const REGULATORY_LIMITS: Record<number, string> = {
  45: "light sport limit",
  61: "Part 23 limit",
};

/** The 5 kt scale the two limits sit in. */
const SCALE_KCAS = [50, 55, 60, 65, 70];

type EntryId = "stallSpeed" | "wingLoading";

const ENTRY_SPECS: Record<EntryId, HintSpec & { unit: string }> = {
  stallSpeed: {
    label: "Target stall speed",
    unit: "kt",
    body: "The calibrated stall speed the design is certified to. The Wing area sheet uses the same value, so a change here changes it there.",
    typical: "45 kt for light sport and 61 kt for a small Part 23 aircraft.",
    cell: "Sref!B11",
    cite: "Gudmundsson §3.2.2",
  },
  wingLoading: {
    label: "Wing loading",
    unit: "lb/ft²",
    body: "Weight over wing area. Until you choose one it follows the stall limit. The Wing area sheet uses the same value, so a change here changes it there.",
    cell: "Sref!K3",
    cite: "Gudmundsson eq. (3-7)",
  },
};

const PHASES = [
  { name: "Level turn", key: "bhpTurnSeaLevel", dash: "dash" },
  { name: "Rate of climb", key: "bhpRateOfClimbSeaLevel", dash: undefined },
  { name: "Cruise speed", key: "bhpCruiseSeaLevel", dash: undefined },
  { name: "Ground run", key: "bhpGroundRunSeaLevel", dash: "dashdot" },
  { name: "Service ceiling", key: "bhpServiceCeilingSeaLevel", dash: "dot" },
] as const;

const SPEED_COLUMNS = [
  { id: "speed", header: "Stall speed" },
  { id: "limit", header: "Set by" },
  { id: "clMax", header: "CL max needed" },
];

export default function StallLimits() {
  const { numbers } = useMissionSheet();
  const clMaxDesign = useAtomValue(clMaxAtom);
  const powerRequiredHp = useAtomValue(powerRequiredHpAtom);
  const statuses = useAtomValue(quantityStatusesAtom);
  const [stallSpeedKcas, setStallSpeedKcas] = useAtom(stallSpeedKcasAtom);
  const [wingLoadingOverride, setWingLoadingOverride] = useAtom(
    wingLoadingOverrideAtom
  );
  const stallLimitWingLoading = useAtomValue(stallLimitWingLoadingAtom);
  // Written on leaving the field, so half a number never moves the design.
  const [drafts, setDrafts] = useState<Partial<Record<EntryId, string>>>({});

  const curves = useMemo(
    () => missionCurves(numbers, deriveMission(numbers)),
    [numbers]
  );
  const desired = numbers.desiredWingLoading;
  const stallSpeed = numbers.stallSpeedKcas;
  const verdict = useMemo(
    () => missionVerdict(curves, desired, powerRequiredHp),
    [curves, desired, powerRequiredHp]
  );

  const x = curves.map((point) => point.wingLoading);
  const speeds = [
    ...new Set([
      ...SCALE_KCAS,
      ...Object.keys(REGULATORY_LIMITS).map(Number),
      stallSpeed,
    ]),
  ].sort((a, b) => a - b);
  const stallLines = speeds.map((speed) => ({
    name: [`${formatNumber(speed, 0)} kt`, REGULATORY_LIMITS[speed]]
      .filter(Boolean)
      .join(", "),
    x,
    y: x.map((wingLoading) => liftCoefficientForStallSpeed(wingLoading, speed)),
    main: speed === stallSpeed,
    dash: REGULATORY_LIMITS[speed] ? undefined : ("dot" as const),
  }));
  const powerLines = PHASES.map(({ name, key, dash }) => ({
    name,
    x,
    y: curves.map((point) => point[key]),
    main: name === verdict.bindingLabel,
    dash: name === verdict.bindingLabel ? undefined : dash,
  }));
  const chosenPoint = (lines: { y: number[] }[]) => ({
    name: "Chosen wing loading",
    x: [desired, desired],
    y: [0, Math.max(...lines.flatMap(({ y }) => y))],
    marker: true,
  });

  const requiredClMax = liftCoefficientForStallSpeed(desired, stallSpeed);
  // At the stall limit the two are equal but for rounding.
  const within = clMaxDesign - requiredClMax > -1e-3;
  const needed = formatNumber(requiredClMax, 3);
  const stallText = `${formatNumber(stallSpeed, 0)} kt`;

  const entry = (
    id: EntryId,
    committed: number,
    commit: (value: number) => void
  ) => {
    const value = drafts[id] ?? String(Number(committed.toFixed(3)));
    const next = Number(value);
    const valid = value.trim() !== "" && Number.isFinite(next) && next > 0;
    return (
      <EntryRow
        id={id}
        spec={ENTRY_SPECS[id]}
        value={value}
        error={valid ? null : "Enter a number above zero."}
        onChange={(raw) => setDrafts({ ...drafts, [id]: raw })}
        onBlur={() => {
          if (drafts[id] !== undefined && valid) commit(next);
          setDrafts({ ...drafts, [id]: undefined });
        }}
      />
    );
  };

  return (
    <SheetFrame
      title={
        within
          ? `The wing can stall at ${stallText}`
          : `The wing cannot stall at ${stallText}`
      }
      note={
        within
          ? `At ${formatNumber(desired)} lb/ft² it needs a CL max of ${needed}, and the design has ${formatNumber(clMaxDesign, 3)}.`
          : `At ${formatNumber(desired)} lb/ft² it needs a CL max of ${needed}, and the design has ${formatNumber(clMaxDesign, 3)}. Add high-lift devices, lower the wing loading or raise the stall speed.`
      }
      results={[
        {
          label: "CL max needed",
          value: needed,
          over: !within,
          hint: {
            body: "Lift coefficient the wing must reach to stall at the target speed.",
            formula: "(W/S) ÷ (½·ρ₀·Vs²)",
            cite: "Gudmundsson eq. (3-7)",
          },
        },
        {
          label: "Power needed",
          value:
            verdict.bhpRequired === null
              ? null
              : `${formatNumber(verdict.bhpRequired, 0)} hp`,
          over: !verdict.consistentWithSref,
          hint: {
            body: `Sea level power for the most demanding phase, ${verdict.bindingLabel?.toLowerCase()}.`,
          },
        },
      ]}
      entries={
        <>
          {entry("stallSpeed", stallSpeedKcas, setStallSpeedKcas)}
          {entry("wingLoading", desired, setWingLoadingOverride)}
          <CarriedRow
            id="stall-clmax"
            spec={{
              label: "Design CL max",
              body: "The lift coefficient the wing reaches, from the Wing area sheet.",
              cell: "Sref!B10",
            }}
            value={formatNumber(clMaxDesign, 3)}
            confirmed={statuses.clMax === "confirmed"}
          />
          {wingLoadingOverride === null ? null : (
            <ResetButton
              onClick={() => {
                setWingLoadingOverride(null);
                setDrafts({});
              }}
            >
              {`Go back to the stall limit, ${formatNumber(stallLimitWingLoading)} lb/ft²`}
            </ResetButton>
          )}
        </>
      }
    >
      <Figure
        id="stall-lift"
        title="Lift coefficient each stall speed needs"
        body="Read up from the chosen wing loading to a stall speed for the lift coefficient the wing must reach. A stall speed is possible where its line is below the design CL max."
        cite="Gudmundsson Fig. 3-5"
      >
        <SheetChart
          label={`Stalling at ${stallText} needs a lift coefficient of ${needed} at the chosen wing loading.`}
          x="Wing loading, lb/ft²"
          y="CL max needed"
          height={440}
          lines={[
            ...stallLines,
            {
              name: "Design CL max",
              x: [x[0], x[x.length - 1]],
              y: [clMaxDesign, clMaxDesign],
              limit: true,
            },
            chosenPoint(stallLines),
          ]}
        />
      </Figure>
      <Figure
        id="stall-power"
        title="Power each phase needs"
        body="The same wing loadings against the sea level power each phase of the mission needs. The red line is the power chosen on the Wing area sheet."
      >
        <SheetChart
          label="Sea level power each phase needs against wing loading."
          x="Wing loading, lb/ft²"
          y="Power at sea level, hp"
          height={380}
          lines={[
            ...powerLines,
            {
              name: "Power chosen",
              x: [x[0], x[x.length - 1]],
              y: [powerRequiredHp, powerRequiredHp],
              limit: true,
            },
            chosenPoint(powerLines),
          ]}
        />
      </Figure>
      <Panel flush title="At the chosen wing loading">
        <DataTable
          columns={SPEED_COLUMNS}
          rows={speeds.map((speed) => {
            const clMax = liftCoefficientForStallSpeed(desired, speed);
            return {
              id: String(speed),
              chosen: speed === stallSpeed,
              cells: {
                speed: `${formatNumber(speed, 1)} kt`,
                limit:
                  REGULATORY_LIMITS[speed] ??
                  (speed === stallSpeed ? "your target" : ""),
                clMax: (
                  <span className={clMax - clMaxDesign > 1e-3 ? "text-accent-dark" : ""}>
                    {formatNumber(clMax, 3)}
                  </span>
                ),
              },
            };
          })}
        />
      </Panel>
      <Folded title="Stall speed limits by certification basis">
        <StallLimitTable />
      </Folded>
    </SheetFrame>
  );
}
