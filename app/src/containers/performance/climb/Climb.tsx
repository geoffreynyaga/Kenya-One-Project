import { useMemo } from "react";

import { SheetChart } from "../../../components/chart/SheetChart";
import { Blocked } from "../../../components/sheet/Blocked";
import { ResetButton } from "../../../components/sheet/EntryRow";
import type { HintSpec } from "../../../components/sheet/Hint";
import { InputSection } from "../../../components/sheet/InputSection";
import { Figure, Notes, Panel } from "../../../components/sheet/Panel";
import {
  CarriedList,
  entryWaiting,
  SheetEntry,
  type EntrySpec,
} from "../../../components/sheet/SheetEntry";
import { SheetFrame } from "../../../components/sheet/SheetFrame";
import { ValueRow } from "../../../components/sheet/ValueRow";
import { climb, climbWarnings, type ClimbResult } from "./climbCompute";
import { climbInputIssues } from "./climbSchema";
import { useClimbSheet } from "./useClimbSheet";

const nf = (value: number, digits = 2) =>
  Number.isFinite(value)
    ? new Intl.NumberFormat("en-US", {
        maximumFractionDigits: digits,
        minimumFractionDigits: digits,
      }).format(value)
    : "—";

const q = (value: number, unit: string, digits = 0) =>
  Number.isFinite(value) ? `${nf(value, digits)} ${unit}` : "—";

interface CarriedSpec extends HintSpec {
  key: string;
  unit?: string;
  value: number;
}

const STUDY_ALTITUDE: EntrySpec<"studyAltitudeFt"> = {
  field: "studyAltitudeFt",
  label: "Study altitude",
  unit: "ft",
  body: "Altitude for the power-lapse and propeller-efficiency comparison.",
  cell: "B57",
  typical: "Choose an altitude relevant to the mission or climb requirement.",
};

/** Names the scenarios by how the propeller compares with the one chosen. */
const scenario = (efficiency: number, index: number) => ({
  name: `Efficiency ${efficiency}`,
  main: index === 1,
  dash: index === 0 ? ("dash" as const) : undefined,
});

function Results({ result }: { result: ClimbResult }) {
  const rates = result.rateSweepSeaLevel.map((point) => point.rateSeaLevelFpm);
  const compared = result.bestRateSweep.flatMap((row) => row.ratesFpm);

  return (
    <>
      <Figure
        id="cl-rate-envelope"
        title="Rate of climb against speed"
        body="Each curve begins at its stall speed and ends where no excess power is left. The upright line is the calculated sea-level peak."
      >
        <SheetChart
          label={`At sea level the climb peaks at ${q(result.bestRateSpeedFromCurveKtas, "kt", 1)}.`}
          x="Airspeed, kt"
          y="Rate of climb, ft/min"
          lines={[
            {
              name: "Sea level",
              x: result.rateSweepSeaLevel.map((point) => point.speedKtas),
              y: rates,
              main: true,
            },
            {
              name: "Cruise altitude",
              x: result.rateSweepCruise.map((point) => point.speedKtas),
              y: result.rateSweepCruise.map((point) => point.rateCruiseFpm),
              dash: "dash",
            },
            {
              name: "Peak",
              x: [
                result.bestRateSpeedFromCurveKtas,
                result.bestRateSpeedFromCurveKtas,
              ],
              y: [Math.min(...rates, 0), Math.max(...rates)],
              marker: true,
            },
          ]}
        />
      </Figure>

      <Figure
        id="cl-power-envelope"
        title="Power required against power available"
        body="Shaft power at constant propeller efficiency gives the level line of available power. Where it meets the required power is the fastest the aircraft can fly level."
      >
        <SheetChart
          label="Power required rises to meet the power available at the highest level speed."
          x="Airspeed, kt"
          y="Power, ft·lb/s"
          lines={[
            {
              name: "Required",
              x: result.powerCurve.map((point) => point.speedKtas),
              y: result.powerCurve.map((point) => point.powerRequired),
              main: true,
            },
            {
              name: "Available",
              x: result.powerCurve.map((point) => point.speedKtas),
              y: result.powerCurve.map((point) => point.powerAvailable),
              dash: "dash",
            },
          ]}
        />
      </Figure>

      <div className="grid gap-6 2xl:grid-cols-2">
        <Figure
          id="cl-rate-comparison"
          title="Best rate at three propeller efficiencies"
          body="The efficiency chosen for the climb, with 0.10 taken off and 0.10 added. Speed is in feet per second because the closed form uses those units."
        >
          <SheetChart
            label="Rate of climb against speed for three propeller efficiencies."
            x="Speed, ft/s"
            y="Rate of climb, ft/min"
            lines={[
              ...result.bestRateSweepEfficiencies.map((efficiency, index) => ({
                ...scenario(efficiency, index),
                x: result.bestRateSweep.map((row) => row.speedFps),
                y: result.bestRateSweep.map((row) => row.ratesFpm[index]),
              })),
              {
                name: "Best-rate speed",
                x: [result.bestRateSpeedFps, result.bestRateSpeedFps],
                y: [Math.min(...compared, 0), Math.max(...compared)],
                marker: true,
              },
            ]}
          />
        </Figure>

        <Figure
          id="cl-altitude-sensitivity"
          title="The same three at the study altitude"
          body="Each efficiency gets its own speed range at the study altitude, from stall to the speed where no excess power is left."
        >
          <SheetChart
            label="Rate of climb at the study altitude for three propeller efficiencies."
            x="Calibrated airspeed, kt"
            y="Rate of climb, ft/min"
            lines={result.altitudeStudySeries.map((series, index) => ({
              ...scenario(series.efficiency, index),
              x: series.points.map((point) => point.speedKcas),
              y: series.points.map((point) => point.ratesFpm[0]),
            }))}
          />
        </Figure>
      </div>

      <div className="grid items-start gap-2 2xl:grid-cols-3">
        <Panel title="Climb at cruise speed"><dl className="m-0">
            <ValueRow
              hint={{
                body: "Dynamic pressure at the stated speed and sea-level density.",
                cell: "B10",
                formula: "q = ½ρV²",
              }}
              id="cl-q"
              label="Dynamic pressure"
              value={q(result.dynamicPressure, "lbf/ft²", 2)}
            />
            <ValueRow
              hint={{
                body: "Constant-efficiency propeller thrust from shaft power.",
                cell: "B12",
                formula: "T = ηp P ÷ V",
              }}
              id="cl-thrust"
              label="Approximate thrust"
              value={q(result.thrustLbf, "lbf")}
            />
            <ValueRow
              hint={{
                body: "The climb angle is solved to consistency because its cosine changes induced drag.",
                cell: "E14",
              }}
              id="cl-angle"
              label="Converged climb angle"
              value={`${nf(result.climbAngleDeg, 2)}°`}
            />
            <ValueRow
              hint={{
                body: "Rate at the general cruise-speed condition; this is distinct from the maximum rate below.",
                cell: "B15",
                formula: "ROC = 60 V sinθ",
              }}
              id="cl-general-rate"
              label="Rate at cruise speed"
              value={q(result.rateOfClimbFpm, "ft/min")}
            />
          </dl></Panel>

        <Panel title="Best rate, simplified model"><dl className="m-0">
            <ValueRow
              hint={{
                body: "Maximum lift-to-drag ratio for the parabolic drag polar.",
                cell: "E5",
                formula: "(L/D)max = 1 ÷ (2√(k CD0))",
              }}
              id="cl-ldmax"
              label="Maximum lift-to-drag"
              value={nf(result.liftToDragMax, 2)}
            />
            <ValueRow
              hint={{
                body: "The closed-form speed at which excess power, and therefore climb rate, is greatest.",
                cell: "B19",
              }}
              id="cl-vy"
              label="Best-rate speed"
              value={q(result.bestRateSpeedKtas, "kt", 1)}
            />
            <ValueRow
              hint={{
                body: "The sampled curve peak. It is derived from the live curve and is not stored as an input.",
                cell: "E19",
              }}
              id="cl-vy-curve"
              label="Curve peak"
              value={q(result.bestRateSpeedFromCurveKtas, "kt", 1)}
            />
            <ValueRow
              emphasis
              hint={{
                body: "Available specific power minus the minimum specific power required by the simplified drag model.",
                cell: "B33",
              }}
              id="cl-best-rate"
              label="Best rate"
              value={q(result.bestRateFpm, "ft/min")}
            />
          </dl></Panel>

        <Panel title="Altitude study"><dl className="m-0">
            <ValueRow
              hint={{
                body: "Standard-atmosphere density at the selected study altitude.",
                cell: "B58",
              }}
              id="cl-study-density"
              label="Density"
              value={nf(result.studyDensity, 6)}
            />
            <ValueRow
              hint={{
                body: "Study density divided by sea-level density.",
                cell: "B59",
                formula: "σ = ρalt ÷ ρ0",
              }}
              id="cl-density-ratio"
              label="Density ratio"
              value={nf(result.studyDensityRatio, 4)}
            />
            <ValueRow
              hint={{
                body: "Rated shaft power after the density power-lapse model.",
                cell: "B54",
              }}
              id="cl-study-power"
              label="Shaft power"
              value={q(result.studyPowerBhp, "bhp")}
            />
          </dl></Panel>
      </div>
    </>
  );
}

export default function Climb() {
  const sheet = useClimbSheet();
  const { inputs } = sheet;
  const issues = climbInputIssues(inputs);
  const result = useMemo(
    () =>
      issues.length === 0 && sheet.waiting.length === 0
        ? climb(inputs)
        : null,
    [inputs, issues.length, sheet.waiting.length]
  );

  const carried: CarriedSpec[] = [
    {
      key: "propEfficiencyClimb",
      label: "Climb propeller efficiency",
      value: inputs.propEfficiencyClimb,
      cell: "B9",
      origin: "SREF",
      body: "Chosen with the climb requirement in Sref & Power and carried here read-only.",
    },
    {
      key: "mtowLb",
      label: "Design weight",
      unit: "lb",
      value: inputs.mtowLb,
      cell: "P9",
      origin: "MTOW",
      body: "Maximum takeoff weight. Rate of climb is excess power divided by this weight.",
    },
    {
      key: "cruiseSpeedKnots",
      label: "Cruise speed",
      unit: "kt",
      value: inputs.cruiseSpeedKtas,
      cell: "B5",
      origin: "SREF",
      body: "The speed used for the general climb condition; the best-rate speed is derived separately.",
    },
    {
      key: "stallSpeedKcas",
      label: "Stall speed",
      unit: "kt",
      value: inputs.stallSpeedKcas,
      cell: "—",
      body: "The live clean-stall boundary. No climb curve is drawn below it.",
    },
    {
      key: "propellerDiameterFt",
      label: "Propeller diameter",
      unit: "ft",
      value: inputs.propellerDiameterFt,
      cell: "C8",
      origin: "TAKE-OFF",
      body: "Confirmed propeller geometry used only for the advance-ratio calculation.",
    },
    {
      key: "cd0",
      label: "Minimum drag coefficient",
      value: inputs.cdMin,
      cell: "P6",
      origin: "DRAG",
      body: "Clean parasite drag carried from its owning stage.",
    },
  ];

  const entries = (
    <>
      <InputSection
        open={sheet.openSections.climb}
        title="Altitude study"
        unresolved={sheet.entryError("studyAltitudeFt") ? 1 : 0}
        onToggle={(open) => sheet.toggleSection("climb", open)}
      >
        <SheetEntry prefix="cl" sheet={sheet} spec={STUDY_ALTITUDE} />
      </InputSection>
      <InputSection
        open={sheet.openSections.carried}
        title="From other sheets"
        onToggle={(open) => sheet.toggleSection("carried", open)}
      >
        <CarriedList
          prefix="cl"
          specs={carried.map((spec) => ({
            ...spec,
            value: nf(spec.value, 4),
            resolved: sheet.quantityStatus(spec.key) === "confirmed",
          }))}
        />
      </InputSection>
      <ResetButton onClick={sheet.reset}>Reset climb entries</ResetButton>
    </>
  );

  if (result === null || !result.hasClimbSolution)
    return (
      <SheetFrame
        title="Climb"
        results={["Best rate of climb", "Best-rate speed", "Climb angle"].map(
          (label) => ({ label, value: null })
        )}
        entries={entries}
      >
        <Blocked
          waiting={[...sheet.waiting, ...entryWaiting(sheet, [STUDY_ALTITUDE])]}
          problems={[
            ...issues.map((issue) => issue.message),
            ...(result?.noSolutionReason ? [result.noSolutionReason] : []),
          ]}
        />
      </SheetFrame>
    );

  return (
    <SheetFrame
      title={`Climbs ${q(result.bestRateFpm, "ft/min")} at ${q(
        result.bestRateSpeedKtas,
        "kt"
      )}`}
      note="Best rate at sea level and takeoff weight. Rate of climb is the power left over after drag, divided by weight."
      results={[
        { label: "Best rate of climb", value: q(result.bestRateFpm, "ft/min") },
        { label: "Best-rate speed", value: q(result.bestRateSpeedKtas, "kt", 1) },
        { label: "Climb angle", value: `${nf(result.climbAngleDeg, 2)}°` },
        { label: "Best lift to drag", value: nf(result.liftToDragMax, 2) },
      ]}
      entries={entries}
    >
      <Results result={result} />
      <Notes idPrefix="cl" warnings={climbWarnings(inputs, result)} />
    </SheetFrame>
  );
}
