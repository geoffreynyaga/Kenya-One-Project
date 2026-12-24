import { useMemo } from "react";

import {
  aerodynamicCentreMacAtom,
  clAtMinimumDragAtom,
  mainGearMacAtom,
  stallAngleDegAtom,
  tailArmFtAtom,
  thrustArmFtAtom,
  thrustLineOffsetFtAtom,
} from "../../../domain/atoms";
import { SheetChart } from "../../../components/chart/SheetChart";
import { Blocked } from "../../../components/sheet/Blocked";
import { ResetButton } from "../../../components/sheet/EntryRow";
import type { HintSpec } from "../../../components/sheet/Hint";
import { InputSection } from "../../../components/sheet/InputSection";
import { Figure, Notes, Panel } from "../../../components/sheet/Panel";
import {
  SeedRow,
  useSeedEstimates,
  type SeedRowSpec,
} from "../../../components/sheet/SeedRow";
import {
  CarriedList,
  entryEstimates,
  entryWaiting,
  SheetEntry,
  type EntrySpec,
} from "../../../components/sheet/SheetEntry";
import { SheetFrame } from "../../../components/sheet/SheetFrame";
import { ValueRow } from "../../../components/sheet/ValueRow";
import { CgGuide, CruisePowerGuide } from "./CruiseGuides";
import { cruise, cruiseWarnings } from "./cruiseCompute";
import { cruiseInputIssues } from "./cruiseSchema";
import { useCruiseSheet, type EntryField } from "./useCruiseSheet";

const nf = (value: number, digits = 2) =>
  Number.isFinite(value)
    ? new Intl.NumberFormat("en-US", {
        maximumFractionDigits: digits,
        minimumFractionDigits: digits,
      }).format(value)
    : "—";

const q = (value: number, unit: string, digits = 0) =>
  Number.isFinite(value) ? `${nf(value, digits)} ${unit}` : "—";

const ENTRY_FIELDS: EntrySpec<EntryField>[] = [
  {
    field: "cruisePowerFraction",
    label: "Cruise power fraction",
    guide: <CruisePowerGuide />,
    cell: "B8",
    body: "The fraction of installed shaft power held at the selected cruise condition.",
    typical: "Choose from the engine operating limit and mission objective; it is not a universal aircraft constant.",
  },
  {
    field: "bankAngleDeg",
    label: "Bank angle",
    unit: "°",
    cell: "B38",
    body: "Bank angle for the turning-stall comparison. The magnitude must remain below 90 degrees.",
  },
  {
    field: "forwardCgMac",
    label: "Forward CG",
    guide: <CgGuide />,
    unit: "of MAC",
    cell: "B46",
    body: "Forward loading limit as a fraction of mean aerodynamic chord. It remains a local assumption until Weight & Balance owns the live envelope.",
  },
  {
    field: "aftCgMac",
    label: "Aft CG",
    guide: <CgGuide aft />,
    unit: "of MAC",
    cell: "B47",
    body: "Aft loading limit as a fraction of mean aerodynamic chord. The forward value must remain ahead of this one.",
  },
];

/** Quantities Cruise needs that no other sheet settles. */
const SEED_FIELDS: SeedRowSpec[] = [
  {
    quantityKey: "clAtMinimumDrag",
    atom: clAtMinimumDragAtom,
    label: "Lift coefficient at minimum drag",
    cell: "H25",
    body: "Shifts the adjusted drag polar to the section's measured minimum-drag lift coefficient. Zero is valid for a symmetric section.",
  },
  {
    quantityKey: "stallAngleDeg",
    atom: stallAngleDegAtom,
    unit: "°",
    label: "Wing stall angle",
    cell: "B25",
    body: "Angle of attack at which the wing stalls, read from the section data and corrected for the finite wing.",
  },
  {
    quantityKey: "tailArmFt",
    atom: tailArmFtAtom,
    unit: "ft",
    label: "Tail arm",
    body: "Distance from the wing aerodynamic centre to the horizontal tail aerodynamic centre.",
    typical: "Roughly half the fuselage length on a conventional layout.",
  },
  {
    quantityKey: "thrustArmFt",
    atom: thrustArmFtAtom,
    unit: "ft",
    label: "Thrust arm",
    body: "Longitudinal distance from the centre of gravity to the propeller plane.",
  },
  {
    quantityKey: "thrustLineOffsetFt",
    atom: thrustLineOffsetFtAtom,
    unit: "ft",
    label: "Thrust-line offset",
    body: "Vertical offset of the thrust line from the centre of gravity. It sets the pitching moment a power change produces.",
  },
  {
    quantityKey: "aerodynamicCentreMac",
    atom: aerodynamicCentreMacAtom,
    unit: "of MAC",
    label: "Aerodynamic-centre station",
    body: "Wing aerodynamic centre as a fraction of mean aerodynamic chord.",
    typical: "Near 0.25 for an unswept wing at low speed.",
  },
  {
    quantityKey: "mainGearMac",
    atom: mainGearMacAtom,
    unit: "of MAC",
    label: "Main-gear station",
    body: "Main landing gear contact point as a fraction of mean aerodynamic chord, measured from the leading edge.",
  },
];

interface CarriedSpec extends HintSpec {
  key: string;
  unit?: string;
  value: number;
}

export default function Cruise() {
  const sheet = useCruiseSheet();
  const { inputs } = sheet;
  const seeds = useSeedEstimates(SEED_FIELDS);
  const issues = cruiseInputIssues(inputs);
  const result = useMemo(
    () =>
      issues.length === 0 && sheet.waiting.length === 0
        ? cruise(inputs)
        : null,
    [inputs, issues.length, sheet.waiting.length]
  );

  const carried: CarriedSpec[] = [
    {
      key: "cruiseAltitudeFt",
      label: "Cruise altitude",
      unit: "ft",
      value: inputs.cruiseAltitudeFt,
      cell: "B6",
      origin: "SREF",
      body: "The selected design cruise altitude; it sets density and true stall speed.",
    },
    {
      key: "cruiseSpeedKnots",
      label: "Cruise speed",
      unit: "kt",
      value: inputs.cruiseSpeedKtas,
      cell: "B11",
      origin: "SREF",
      body: "The requested cruise condition checked against the solved level-flight envelope.",
    },
    {
      key: "propEfficiencyCruise",
      label: "Cruise propeller efficiency",
      value: inputs.propEfficiencyCruise,
      cell: "B7",
      origin: "SREF",
      body: "Propeller efficiency at cruise, carried from its owning sizing stage.",
    },
    {
      key: "mtowLb",
      label: "Design weight",
      unit: "lb",
      value: inputs.mtowLb,
      cell: "P9",
      origin: "MTOW",
      body: "Maximum takeoff weight used for this conservative performance envelope.",
    },
    {
      key: "clMax",
      label: "Maximum lift coefficient",
      value: inputs.clMax,
      cell: "P11",
      origin: "SREF",
      body: "The confirmed clean maximum lift coefficient that sets stall.",
    },
    {
      key: "cd0",
      label: "Minimum drag coefficient",
      value: inputs.cdMin,
      cell: "P6",
      origin: "DRAG",
      body: "Confirmed clean parasite drag; it closes the drag-area design loop.",
    },
    {
      key: "oswaldEfficiency",
      label: "Span efficiency",
      value: inputs.inducedDragFactor,
      cell: "P7",
      origin: "WING & AIRFOIL",
      body: "Shown as the resulting induced-drag factor used by the polar.",
    },
  ];

  const entries = (
    <>
      <InputSection
        open={sheet.openSections.loading}
        title="Condition and loading"
        unresolved={
          ENTRY_FIELDS.filter(({ field }) => sheet.entryError(field)).length
        }
        onToggle={(open) => sheet.toggleSection("loading", open)}
      >
        {ENTRY_FIELDS.map((spec) => (
          <SheetEntry key={spec.field} prefix="cr" sheet={sheet} spec={spec} />
        ))}
      </InputSection>
      <InputSection
        open={sheet.openSections.seeded}
        provisional={seeds.length}
        title="Layout estimates"
        onToggle={(open) => sheet.toggleSection("seeded", open)}
      >
        {SEED_FIELDS.map((spec) => (
          <SeedRow idPrefix="cr-seed" key={spec.quantityKey} spec={spec} />
        ))}
      </InputSection>
      <InputSection
        open={sheet.openSections.carried}
        title="From other sheets"
        onToggle={(open) => sheet.toggleSection("carried", open)}
      >
        <CarriedList
          prefix="cr"
          specs={carried.map((spec) => ({
            ...spec,
            value: nf(spec.value, 4),
            resolved: sheet.quantityStatus(spec.key) === "confirmed",
          }))}
        />
      </InputSection>
      <ResetButton onClick={sheet.reset}>Reset cruise entries</ResetButton>
    </>
  );
  const estimates = [...entryEstimates(sheet, ENTRY_FIELDS), ...seeds];

  if (result === null || !result.simpleLimits.holdsHeight)
    return (
      <SheetFrame
        title="Cruise"
        estimates={estimates}
        results={["Top level speed", "Lowest level speed", "Stall speed"].map(
          (label) => ({ label, value: null })
        )}
        entries={entries}
      >
        <Blocked
          waiting={[...sheet.waiting, ...entryWaiting(sheet, ENTRY_FIELDS)]}
          problems={[
            ...issues.map((issue) => issue.message),
            ...(result?.noSolutionReason ? [result.noSolutionReason] : []),
          ]}
        />
      </SheetFrame>
    );

  const polarSpeeds = result.polar.map((point) => point.speedKtas);
  const top = q(result.adjustedLimits.maxKtas, "kt");
  return (
    <SheetFrame
      title={
        result.cruiseConditionSupported
          ? `Top level speed is ${top}`
          : `Cannot hold ${q(inputs.cruiseSpeedKtas, "kt")} in level flight`
      }
      note={`At ${q(inputs.cruiseAltitudeFt, "ft")} with ${nf(
        100 * inputs.cruisePowerFraction,
        0
      )}% power, thrust meets drag at ${top}.`}
      estimates={estimates}
      results={[
        {
          label: "Top level speed",
          value: q(result.adjustedLimits.maxKtas, "kt", 1),
          over: !result.cruiseConditionSupported,
        },
        {
          label: "Lowest level speed",
          value: q(result.adjustedLimits.minKtas, "kt", 1),
        },
        { label: "Stall speed", value: q(result.stallSpeedKcas, "kt", 1) },
        {
          label: "Best endurance",
          value: q(result.maxEnduranceSpeedKtas, "kt", 1),
        },
      ]}
      entries={entries}
    >
      {!result.cruiseConditionSupported ? (
        <p
          role="alert"
          className="m-0 max-w-[80ch] rounded-lg bg-accent-wash px-5 py-4 text-accent-dark"
        >
          The cruise speed lies outside what this power and altitude can hold.
          Raise the power fraction, or lower the speed or altitude.
        </p>
      ) : null}

      <Figure
        id="cr-drag-envelope"
        title="Drag and thrust against airspeed"
        body="The curves begin at the stall and end where thrust available meets drag."
      >
        <SheetChart
          label={`Thrust available meets drag at ${top}.`}
          x="Airspeed, kt"
          y="Force, lb"
          lines={[
            {
              name: "Drag",
              x: polarSpeeds,
              y: result.polar.map((point) => point.dragLbf),
              main: true,
            },
            {
              name: "Thrust available",
              x: polarSpeeds,
              y: result.polar.map((point) => point.thrustAvailableLbf),
            },
            {
              name: "Parasite drag",
              x: polarSpeeds,
              y: result.polar.map((point) => point.dragMinLbf),
              dash: "dash",
            },
            {
              name: "Induced drag",
              x: polarSpeeds,
              y: result.polar.map((point) => point.dragInducedLbf),
              dash: "dot",
            },
          ]}
        />
      </Figure>

      <Figure
        id="cr-lift-envelope"
        title="Lift coefficient needed against airspeed"
        body="The lift coefficient needed rises as speed falls. The curve starts where it reaches the clean maximum."
      >
        <SheetChart
          label="Lift coefficient needed rises to the maximum at the stall."
          x="Airspeed, kt"
          y="Lift coefficient"
          lines={[
            {
              name: "Needed",
              x: polarSpeeds,
              y: result.polar.map((point) => point.cl),
              main: true,
            },
            {
              name: "Maximum",
              x: [polarSpeeds[0], polarSpeeds[polarSpeeds.length - 1]],
              y: [inputs.clMax, inputs.clMax],
              limit: true,
            },
          ]}
        />
      </Figure>

      <div className="grid gap-6 2xl:grid-cols-2">
        <Figure
          id="cr-polar-comparison"
          title="Simple and adjusted drag polars"
          body="The adjusted polar puts minimum drag at the section's own lift coefficient instead of at zero lift."
        >
          <SheetChart
            label="Drag coefficient against airspeed from the simple and adjusted polars."
            x="Airspeed, kt"
            y="Drag coefficient"
            lines={[
              {
                name: "Simple",
                x: polarSpeeds,
                y: result.polar.map((point) => point.cd),
                dash: "dash",
              },
              {
                name: "Adjusted",
                x: polarSpeeds,
                y: result.polar.map((point) => point.cdAdjusted),
                main: true,
              },
            ]}
          />
        </Figure>
        <Figure
          id="cr-stall-altitude"
          title="Stall speed against altitude"
          body="At one maximum lift coefficient the calibrated stall speed stays the same, while true stall speed rises as the air thins."
        >
          <SheetChart
            label="True stall speed rises with altitude while calibrated stall speed stays the same."
            x="Stall speed, kt"
            y="Altitude, ft"
            lines={[
              {
                name: "True",
                x: result.stallByAltitude.map((point) => point.stallSpeedKtas),
                y: result.stallByAltitude.map((point) => point.altitudeFt),
                main: true,
              },
              {
                name: "Calibrated",
                x: result.stallByAltitude.map((point) => point.stallSpeedKcas),
                y: result.stallByAltitude.map((point) => point.altitudeFt),
                marker: true,
              },
            ]}
          />
        </Figure>
      </div>

      <div className="grid items-start gap-2 2xl:grid-cols-3">
        <Panel title="Cruise condition"><dl className="m-0">
            <ValueRow
              hint={{
                body: "Cruise power follows from the selected fraction of installed power.",
                cell: "B8",
                formula: "Pcruise = fraction × Pinstalled",
              }}
              id="cr-power"
              label="Cruise power"
              value={q(result.cruisePowerBhp, "bhp", 1)}
            />
            <ValueRow
              hint={{
                body: "Dynamic pressure at the requested true airspeed and cruise density.",
                cell: "B12",
                formula: "q = ½ρV²",
              }}
              id="cr-q"
              label="Dynamic pressure"
              value={q(result.dynamicPressure, "lbf/ft²", 2)}
            />
            <ValueRow
              hint={{
                body: "Constant-efficiency power divided by true airspeed.",
                cell: "Y4",
                formula: "T = ηp P ÷ VTAS",
              }}
              id="cr-thrust"
              label="Approximate thrust"
              value={q(result.thrustSettingLbf, "lbf", 1)}
            />
          </dl></Panel>

        <Panel title="Stall and endurance"><dl className="m-0">
            <ValueRow
              hint={{
                body: "Clean sea-level stall at maximum lift coefficient.",
                cell: "B36",
                formula: "VS = √(2W ÷ ρSCLmax)",
              }}
              id="cr-stall"
              label="Clean stall"
              value={q(result.stallSpeedKcas, "kt", 1)}
            />
            <ValueRow
              hint={{
                body: "Clean stall increased by the load factor required to hold altitude in the selected bank.",
                cell: "B39",
                formula: "VS,bank = VS ÷ √cosφ",
              }}
              id="cr-banked-stall"
              label={`Stall at ${nf(inputs.bankAngleDeg, 0)}° bank`}
              value={q(result.stallSpeedBankedKcas, "kt", 1)}
            />
            <ValueRow
              hint={{
                body: "True airspeed that maximises the endurance objective for the simple parabolic polar.",
                cell: "L52",
              }}
              id="cr-endurance-speed"
              label="Best-endurance speed"
              value={q(result.maxEnduranceSpeedKtas, "kt", 1)}
            />
          </dl></Panel>

        <Panel title="Stall balance, comparison only">
          <p className="m-0 mb-2 text-small text-ink-muted">
            Do not design to these. The moment balance they come from does not
            keep its units, so they stay out of the results above.
          </p>
          <dl>
            {result.cgStallSpeeds.map((stall) => (
              <ValueRow
                hint={{
                  body: "Legacy centre-of-gravity and power-state stall comparison. Review the defect notes before using it.",
                }}
                id={`cr-cg-${stall.cg}-${stall.power}`}
                key={`${stall.cg}-${stall.power}`}
                label={`${stall.cg === "forward" ? "Forward" : "Aft"} CG, power ${stall.power}`}
                value={q(stall.speedKcas, "kt", 1)}
              />
            ))}
          </dl>
        </Panel>
      </div>

      <Notes idPrefix="cr" warnings={cruiseWarnings(inputs, result)} />
    </SheetFrame>
  );
}
