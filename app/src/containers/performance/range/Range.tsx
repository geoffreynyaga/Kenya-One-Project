/*
 * Performance 04 — Range and endurance. How far the fuel goes under four
 * different ideas of what "cruise" means, how long the aeroplane can stay up,
 * and what each mile costs in fuel.
 */
import { crewedPropulsionAtom } from "../../../domain/atoms";
import { useAtomValue } from "jotai";
import { ElectricSizing } from "../../InitialSizing/ElectricSizing";
import { useMemo } from "react";

import { SheetChart } from "../../../components/chart/SheetChart";
import { Blocked } from "../../../components/sheet/Blocked";
import {
  DataTable,
  type DisplayColumn,
  type DisplayRow,
} from "../../../components/sheet/DataTable";
import { ResetButton } from "../../../components/sheet/EntryRow";
import { Folded } from "../../../components/sheet/Folded";
import { Hint, type HintSpec } from "../../../components/sheet/Hint";
import { InputSection } from "../../../components/sheet/InputSection";
import { Figure, Notes, Panel } from "../../../components/sheet/Panel";
import {
  CarriedList,
  entryEstimates,
  entryWaiting,
  Readings,
  SheetEntry,
  type EntrySpec,
  type Reading,
} from "../../../components/sheet/SheetEntry";
import { SheetFrame } from "../../../components/sheet/SheetFrame";
import { range, rangeWarnings } from "./rangeCompute";
import { rangeInputIssues } from "./rangeSchema";
import { useRangeSheet } from "./useRangeSheet";
import type { Distance, RangeMethodKey } from "./utils";

const nf = (value: number, digits = 2) => {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
};

const q = (value: number, unit: string, digits = 0) =>
  Number.isFinite(value) ? `${nf(value, digits)} ${unit}` : "—";

const CRUISE_SFC: EntrySpec<"cruiseSfc"> = {
  field: "cruiseSfc",
  label: "Specific fuel consumption",
  unit: "lb/bhp/h",
  body: "Fuel burned per shaft horsepower-hour at the selected cruise condition.",
  cell: "B3",
  typical:
    "Use the selected engine's cruise performance data at the chosen power and altitude.",
};

interface CarriedSpec extends HintSpec {
  key: string;
  value: number;
  unit?: string;
  digits?: number;
}

/** The four cruises, in the order the sheet flies them. */
const METHODS: Array<{
  key: RangeMethodKey;
  label: string;
  cell: string;
  body: string;
}> = [
  {
    key: "speedAndAltitude",
    label: "Constant speed, constant altitude",
    cell: "F5",
    body: "Speed and height both held, so the wing is trimmed to a higher attitude as fuel burns off. This is how an aircraft is usually flown, and it is the only one of the four whose integral is an arctangent rather than a logarithm.",
  },
  {
    key: "altitudeAndAttitude",
    label: "Constant altitude, constant attitude",
    cell: "F10",
    body: "Height and attitude held, so the aircraft slows down as it gets lighter. Slightly further than holding speed, because it spends the end of the cruise nearer the speed drag is least at.",
  },
  {
    key: "speedAndAttitude",
    label: "Constant speed, constant attitude",
    cell: "F15",
    body: "Speed and attitude held, so the aircraft drifts up as it gets lighter — the cruise climb. The furthest of the three flown at the design speed.",
  },
  {
    key: "bestLiftToDrag",
    label: "Cruise climb at best lift-to-drag",
    cell: "F21",
    body: "The same cruise climb, flown at the speed lift-to-drag peaks rather than at the design cruise speed. The longest range the airframe allows, and slower than anyone wants to fly.",
  },
];

export default function Range() {
  const { electric } = useAtomValue(crewedPropulsionAtom);
  return electric ? (
    <ElectricSizing stage="performance/range" />
  ) : (
    <FuelRange />
  );
}

function FuelRange() {
  const sheet = useRangeSheet();
  const { inputs } = sheet;

  const issues = useMemo(() => rangeInputIssues(inputs), [inputs]);
  const computation = useMemo(() => {
    if (sheet.waiting.length > 0 || issues.length > 0) {
      return { result: null, error: null };
    }
    try {
      return { result: range(inputs), error: null };
    } catch (error) {
      return {
        result: null,
        error:
          error instanceof Error ? error.message : "No range solution exists.",
      };
    }
  }, [inputs, issues, sheet.waiting]);
  const { result } = computation;
  const warnings = useMemo(
    () => (result ? rangeWarnings(inputs, result) : []),
    [inputs, result]
  );

  const carried: CarriedSpec[] = [
    {
      key: "cruiseSpeedKnots",
      label: "Cruise speed",
      unit: "kt",
      value: inputs.cruiseSpeedKtas,
      digits: 1,
      cell: "B2",
      origin: "CRUISE",
      body: "The speed the design cruises at. Three of the four ranges are flown at it.",
    },
    {
      key: "cruiseAltitudeFt",
      label: "Cruise altitude",
      unit: "ft",
      value: inputs.cruiseAltitudeFt,
      digits: 0,
      cell: "cruise!B6",
      origin: "SHEET 02",
      body: "Sets the density every lift coefficient here is worked at.",
    },
    {
      key: "propEfficiencyCruise",
      label: "Propeller efficiency",
      value: inputs.propEfficiencyCruise,
      digits: 3,
      cell: "B10",
      origin: "CRUISE",
      body: "Propeller efficiency at cruise speed. It converts the engine's fuel-per-horsepower into fuel-per-pound-of-thrust, which is what the range integrals are written against.",
    },
    {
      key: "cruisePowerFraction",
      label: "Cruise power",
      unit: "%",
      value: 100 * inputs.cruisePowerFraction,
      digits: 0,
      cell: "cruise!B8",
      origin: "CRUISE",
      body: "Fraction of rated power held in the cruise. It sets the fuel flow, which is what the rough time check is built on.",
    },
    {
      key: "installedPowerBhp",
      label: "Installed power",
      unit: "bhp",
      value: inputs.maxRatedPowerBhp,
      digits: 1,
      cell: "take-off!C7",
      origin: "SHEET 02",
      body: sheet.engine
        ? `${sheet.engine.name} at ${sheet.engine.ratedHp} hp, times the engine count.`
        : "No engine has been selected yet.",
    },
    {
      key: "mtowLb",
      label: "Design weight",
      unit: "lb",
      value: inputs.mtowLb,
      digits: 0,
      cell: "take-off!P9",
      origin: "SHEET 01",
      body: "Maximum takeoff weight. The cruise weights below are what is left of it once taxi and the climb are paid for.",
    },
    {
      key: "wingArea",
      label: "Wing area",
      unit: "ft²",
      value: inputs.wingAreaFt2,
      digits: 2,
      cell: "take-off!R10",
      origin: "SHEET 02",
      body: "Reference area. With the weight it fixes the lift coefficient the cruise is flown at.",
    },
    {
      key: "cd0",
      label: "CD min",
      value: inputs.cdMin,
      digits: 5,
      cell: "B6",
      origin: "SHEET 07",
      body: "Parasite drag, clean. With k it sets the best lift-to-drag the airframe can reach.",
    },
    {
      key: "inducedDragFactor",
      label: "Induced drag factor, k",
      value: inputs.inducedDragFactor,
      digits: 5,
      cell: "B5",
      origin: "SHEET 02",
      body: "Induced drag factor.",
    },
    {
      key: "clMax",
      label: "CL max",
      value: inputs.clMax,
      digits: 2,
      cell: "Sref!B10",
      origin: "SHEET 02",
      body: "Maximum lift coefficient. It bounds the polar plotted below and the slow end of the speed sweep.",
    },
    {
      key: "taxiFraction",
      label: "Taxi fraction",
      value: inputs.taxiFraction,
      digits: 3,
      cell: "MTOW!B19",
      origin: "SHEET 01",
      body: "Weight left after start, taxi and takeoff.",
    },
    {
      key: "climbFraction",
      label: "Climb fraction",
      value: inputs.climbFraction,
      digits: 3,
      cell: "MTOW!B20",
      origin: "SHEET 01",
      body: "Weight left after the climb to cruise altitude.",
    },
    {
      key: "cruiseFraction",
      label: "Cruise fraction",
      value: inputs.cruiseFraction,
      digits: 4,
      cell: "MTOW!B23",
      origin: "SHEET 01",
      body: "Weight left after the cruise segment alone, derived during mission sizing from the selected design range.",
    },
    {
      key: "passengerCount",
      label: "Passengers",
      value: inputs.passengerCount,
      digits: 0,
      cell: "MTOW!B7",
      origin: "SHEET 01",
      body: "How many people the aircraft carries. Efficiency is measured in passenger-miles per pound of fuel, so it scales with this.",
    },
    {
      key: "designRangeKm",
      label: "Design range",
      unit: "km",
      value: inputs.designRangeKm,
      digits: 0,
      cell: "MTOW!B8",
      origin: "SHEET 01",
      body: "Mission range selected during weight sizing. The calculated cruise range is checked against it below.",
    },
  ];

  const fuel = {
    entryText: () => sheet.cruiseSfcText,
    entryError: () => sheet.cruiseSfcError,
    setEntry: (_field: "cruiseSfc", raw: string) => sheet.setCruiseSfc(raw),
  };
  const entries = (
    <>
      <InputSection
        open={sheet.openSections.propulsion}
        title="Fuel use"
        unresolved={sheet.cruiseSfcError ? 1 : 0}
        onToggle={(open) => sheet.toggleSection("propulsion", open)}
      >
        <SheetEntry prefix="rg" sheet={fuel} spec={CRUISE_SFC} />
      </InputSection>
      <InputSection
        open={sheet.openSections.carried}
        title="From other sheets"
        onToggle={(open) => sheet.toggleSection("carried", open)}
      >
        <CarriedList
          prefix="rg"
          specs={carried.map((spec) => ({
            ...spec,
            value: nf(spec.value, spec.digits ?? 4),
            resolved: sheet.quantityStatus(spec.key) === "confirmed",
          }))}
        />
      </InputSection>
      <ResetButton onClick={sheet.reset}>Reset range entries</ResetButton>
    </>
  );
  const estimates = entryEstimates(fuel, [CRUISE_SFC]);

  if (result === null)
    return (
      <SheetFrame
        title="Range and endurance"
        estimates={estimates}
        results={["Range at cruise speed", "Best range", "Endurance"].map(
          (label) => ({ label, value: null })
        )}
        entries={entries}
      >
        <Blocked
          waiting={[...sheet.waiting, ...entryWaiting(fuel, [CRUISE_SFC])]}
          problems={[
            ...issues.map((issue) => issue.message),
            ...(computation.error ? [computation.error] : []),
          ]}
        />
      </SheetFrame>
    );

  const condition: Reading[] = [
    [
      "Cruise speed",
      q(result.cruiseSpeedFps, "ft/s", 2),
      "D2",
      "The cruise speed in the units the range integrals are written in.",
    ],
    [
      "Cruise power",
      q(result.cruisePowerBhp, "bhp", 1),
      "cruise!B8",
      "Shaft power held in the cruise. Fuel flow follows from it and the specific fuel consumption.",
    ],
    [
      "Density",
      nf(result.density, 6),
      "B7",
      "Air density at the cruise altitude, from the standard atmosphere.",
    ],
    [
      "Fuel per pound of thrust, per ft",
      nf(result.tsfcPerFt, 8),
      "B4",
      "Fuel burnt per pound of thrust per foot flown. It is the propeller's fuel consumption converted into the form the range integrals need, which is why the cruise speed appears in it.",
    ],
    [
      "Fuel flow",
      `${q(result.fuelFlowLbPerHr, "lb/h", 1)}, ${q(
        result.fuelFlowGalPerHr,
        "gal/h",
        1
      )}`,
      "E31",
      "What the cruise power setting burns, derived rather than typed. US gallons are avgas at 5.87 lb each.",
    ],
  ];

  const cruiseState: Reading[] = [
    [
      "Weight, start of cruise",
      q(result.initialWeightLb, "lb", 1),
      "B8",
      "Maximum takeoff weight less what start, taxi, takeoff and the climb cost.",
    ],
    [
      "Weight, end of cruise",
      q(result.finalWeightLb, "lb", 1),
      "B9",
      "What is left when the cruise fuel is gone.",
    ],
    [
      "Fuel for the cruise",
      q(result.initialWeightLb - result.finalWeightLb, "lb", 1),
      "B8",
      "The difference between the two, and what every range here is spending.",
    ],
    [
      "CL, start of cruise",
      nf(result.clInitial, 4),
      "B12",
      "Lift coefficient needed to hold height at the cruise speed when the aircraft is heaviest.",
    ],
    [
      "CL, end of cruise",
      nf(result.clFinal, 4),
      "B13",
      "The same once the fuel is burnt. Lower, because there is less to hold up.",
    ],
    [
      "CD at cruise entry",
      nf(result.cdCruise, 5),
      "B15",
      "The constant-attitude cases hold the entry lift and drag coefficients throughout cruise.",
    ],
    [
      "Lift to drag in the cruise",
      nf(result.liftToDrag, 3),
      "B16",
      "What the aircraft actually achieves at its design speed.",
    ],
    [
      "Best lift to drag",
      nf(result.liftToDragMax, 3),
      "B17",
      "The best the polar allows, at the lift coefficient where induced and parasite drag are equal.",
    ],
    [
      "Speed for best lift to drag",
      q(result.bestLiftToDragSpeedKtas, "kt", 1),
      "B20",
      "The speed that reaches it. The longest range is flown here, and it is well below the design cruise speed.",
    ],
  ];

  const efficiency: Reading[] = [
    [
      "Specific range",
      q(result.specificRangeNmPerLb, "nm/lb", 3),
      "I32",
      "Nautical miles flown per pound of fuel at the cruise power setting, before any weight comes off.",
    ],
    [
      "Average specific range",
      q(result.averageSpecificRangeNmPerLb, "nm/lb", 3),
      "I34",
      "The whole cruise range divided by the whole cruise fuel. Higher than the instantaneous figure, because the aircraft gets lighter as it goes.",
    ],
    [
      "Passenger-miles per pound",
      q(result.efficiencyPaxMilePerLb, "mi/lb", 3),
      "I36",
      "Passenger-statute-miles per pound of fuel. What a transport aircraft is actually for, and the figure to compare against other types.",
    ],
    [
      "Fuel check",
      q(result.weightChangeLb, "lb", 2),
      "B27",
      "The cruise range run backwards through its own equation. It should give back the fuel the mission fractions put aboard, and the sign is negative because it is weight leaving the aircraft.",
    ],
  ];

  const distanceCells = (distance: Distance) => [
    nf(distance.nm, 1),
    nf(distance.km, 1),
    nf(distance.ft, 0),
  ];

  const bestMethod = METHODS.reduce((best, method) =>
    result.ranges[method.key].nm > result.ranges[best.key].nm ? method : best
  );
  const rangeColumns: DisplayColumn[] = [
    { id: "method", header: "Cruise held at" },
    { id: "nm", header: "Range, nm" },
    { id: "km", header: "Range, km" },
    { id: "ft", header: "Range, ft" },
  ];
  const rangeRows: DisplayRow[] = [
    ...METHODS.map((method) => {
      const [nm, km, ft] = distanceCells(result.ranges[method.key]);
      return {
        id: method.key,
        chosen: method.key === bestMethod.key,
        cells: {
          method: (
            <span className="inline-flex items-center gap-2">
              {method.label}
              <Hint
                inputId={`rg-method-${method.key}`}
                spec={{
                  label: method.label,
                  body: method.body,
                  cell: method.cell,
                }}
              />
            </span>
          ),
          nm,
          km,
          ft,
        },
      };
    }),
    {
      id: "sanity",
      cells: {
        method: (
          <span className="inline-flex items-center gap-2">
            Rough check, fuel aboard ÷ fuel flow
            <Hint
              inputId="rg-sanity"
              spec={{
                label: "Rough check",
                body: "The cruise speed times how long the fuel lasts at the cruise power setting. It takes no account of the weight coming off as fuel burns, so it should land somewhat short of the integrated ranges — near enough to catch a mistake, not near enough to replace them.",
                cell: "K5",
              }}
            />
          </span>
        ),
        nm: distanceCells(result.sanity.distance)[0],
        km: distanceCells(result.sanity.distance)[1],
        ft: distanceCells(result.sanity.distance)[2],
      },
    },
  ];
  const polarColumns: DisplayColumn[] = [
    { id: "cl", header: "CL" },
    { id: "cd", header: "CD" },
    { id: "ld", header: "L/D" },
  ];
  const polarRows: DisplayRow[] = result.polar.map((point) => ({
    id: String(point.cl),
    cells: {
      cl: nf(point.cl, 2),
      cd: nf(point.cd, 5),
      ld: nf(point.liftToDrag, 3),
    },
  }));

  const furthest = Math.max(...result.rangeBySpeed.map((p) => p.rangeNm));
  const reachKm = result.ranges.speedAndAltitude.km;
  return (
    <SheetFrame
      title={`Flies ${q(result.ranges.speedAndAltitude.nm, "nm")} at cruise speed`}
      note={`That is ${q(reachKm, "km")}, ${
        reachKm < inputs.designRangeKm ? "short of" : "enough for"
      } the design range of ${q(inputs.designRangeKm, "km")}.`}
      estimates={estimates}
      results={[
        {
          label: "At cruise speed",
          value: q(result.ranges.speedAndAltitude.nm, "nm"),
          over: reachKm < inputs.designRangeKm,
        },
        {
          label: "Best range",
          value: q(result.ranges.bestLiftToDrag.nm, "nm"),
        },
        { label: "Endurance", value: q(result.enduranceHours, "h", 2) },
        { label: "Best lift to drag", value: nf(result.liftToDragMax, 2) },
      ]}
      entries={entries}
    >
      <Figure
        id="rg-speed-range"
        title="Range against cruise speed"
        body="Fuel burned per foot rises as fast as the feet covered per hour, so range follows lift to drag. The curve ends where cruise power can no longer hold altitude."
      >
        <SheetChart
          label={`Range is longest at ${q(result.bestLiftToDragSpeedKtas, "kt", 1)}.`}
          x="Cruise speed, kt"
          y="Range, nm"
          lines={[
            {
              name: "Range",
              x: result.rangeBySpeed.map((point) => point.speedKtas),
              y: result.rangeBySpeed.map((point) => point.rangeNm),
              main: true,
            },
            {
              name: "Best lift to drag",
              x: [
                result.bestLiftToDragSpeedKtas,
                result.bestLiftToDragSpeedKtas,
              ],
              y: [0, furthest],
              marker: true,
            },
            {
              name: "Cruise",
              x: [inputs.cruiseSpeedKtas, inputs.cruiseSpeedKtas],
              y: [0, furthest],
              marker: true,
            },
          ]}
        />
      </Figure>

      <Panel title="Four ways to fly the same cruise" flush>
        <DataTable columns={rangeColumns} rows={rangeRows} />
        <p className="m-0 border-t border-studio-fill px-5 py-3 text-small text-ink-muted">
          The marked row is the longest and also the slowest. Flying at the
          design speed saves time and burns more fuel.
        </p>
      </Panel>

      <Figure
        id="rg-polar"
        title="Drag and lift to drag against lift coefficient"
        body="Lift to drag peaks where induced and parasite drag are equal, and falls away on both sides. The negative half is the wing inverted, which is why the ratio changes sign through zero."
      >
        <SheetChart
          label={`Lift to drag peaks at ${nf(result.liftToDragMax, 2)}.`}
          x="Lift coefficient"
          y="Lift to drag"
          right="Drag coefficient"
          lines={[
            {
              name: "Lift to drag",
              x: result.polar.map((point) => point.cl),
              y: result.polar.map((point) => point.liftToDrag),
              main: true,
            },
            {
              name: "Drag",
              x: result.polar.map((point) => point.cl),
              y: result.polar.map((point) => point.cd),
              dash: "dash",
              right: true,
            },
          ]}
        />
      </Figure>

      <div className="grid items-start gap-2 xl:grid-cols-2">
        <Panel title="Weight and the polar">
          <Readings prefix="rg-state" rows={cruiseState} />
        </Panel>
        <div className="grid gap-2">
          <Panel title="The cruise condition">
            <Readings prefix="rg-cond" rows={condition} />
          </Panel>
          <Panel title="Fuel for each mile">
            <Readings prefix="rg-eff" rows={efficiency} />
            <p className="m-0 border-t border-studio-fill pt-3 text-small text-ink-muted">
              Worked out from the cruise power and fuel consumption. Recorded
              fuel flow replaces them once the aircraft has flown.
            </p>
          </Panel>
        </div>
      </div>

      <Folded title={`Drag polar at ${result.polar.length} lift coefficients`}>
        <DataTable columns={polarColumns} rows={polarRows} />
      </Folded>

      <Notes idPrefix="rg" warnings={warnings} />
    </SheetFrame>
  );
}
