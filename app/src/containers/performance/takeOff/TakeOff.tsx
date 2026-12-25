import { useMemo } from "react";

import { SheetChart } from "../../../components/chart/SheetChart";
import { Blocked } from "../../../components/sheet/Blocked";
import { ResetButton } from "../../../components/sheet/EntryRow";
import { Hint } from "../../../components/sheet/Hint";
import { InputSection } from "../../../components/sheet/InputSection";
import { Folded } from "../../../components/sheet/Folded";
import { Figure, Notes, Panel, TABLE } from "../../../components/sheet/Panel";
import {
  CarriedList,
  entryEstimates,
  entryWaiting,
  Readings,
  SheetEntry,
  type CarriedSpec,
  type EntrySpec,
  type Reading,
} from "../../../components/sheet/SheetEntry";
import { SheetFrame } from "../../../components/sheet/SheetFrame";
import { ValueRow } from "../../../components/sheet/ValueRow";
import {
  GroundRunStep,
  takeoff,
  takeoffInputIssues,
  takeoffWarnings,
} from "./takeoffCompute";
import { EntryField, SectionKey, useTakeoffSheet } from "./useTakeoffSheet";

const nf = (value: number, digits = 2) => {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
};

const q = (value: number, unit: string, digits = 0) =>
  Number.isFinite(value) ? `${nf(value, digits)} ${unit}` : "—";

const PROPELLER_FIELDS: EntrySpec<EntryField>[] = [
  {
    field: "propellerDiameterFt",
    label: "Propeller diameter",
    unit: "ft",
    cell: "C8",
    body: "Diameter of the disc the blades sweep. Static thrust goes up with it, because a bigger disc accelerates more air by less.",
    typical: "Validate from power, rpm, blade count, tip speed and clearance.",
    cite: "Gudmundsson §14.3.2, Eq. 14-22 and Table 14-2; Raymer §10.4",
    formula: "D = Kp·P¼; Kp = 18.0–20.4 in/BHP¼",
  },
  {
    field: "hubDiameterRatio",
    label: "Hub to propeller diameter",
    cell: "C9",
    body: "How much of the disc the spinner blanks off. That area makes no thrust.",
    typical: "0.15–0.25.",
    formula: "Dhub = ratio·Dₚ",
  },
  {
    field: "propEfficiencyMax",
    label: "Efficiency at top speed",
    cell: "G17",
    body: "Propeller efficiency at the maximum level speed — the last of the four points the curve is fitted through.",
    typical: "About 0.75 fixed-pitch; up to about 0.85 constant-speed.",
    cite: "Gudmundsson §14.4–14.5",
  },
];

const RUN_FIELDS: EntrySpec<EntryField>[] = [
  {
    field: "rollingCl",
    label: "Ground-roll lift coefficient",
    cell: "",
    body: "Lift coefficient at the ground attitude before rotation. Use the wing lift curve at the ground incidence.",
    cite: "Gudmundsson (2013), Ch. 17, p. 806",
  },
  {
    field: "propEfficiencyRapid",
    label: "Efficiency, rapid estimate",
    cell: "D61",
    body: "Low-speed propeller efficiency used by the rapid piston estimate. It depends on propeller type; it is not a universal method coefficient.",
    typical:
      "0.45–0.50 fixed-pitch climb; 0.35–0.45 fixed-pitch cruise; 0.45–0.60 constant-speed.",
    cite: "Gudmundsson §17.3.2, Eq. 17-21",
  },
  {
    field: "obstacleHeightFt",
    label: "Obstacle height",
    unit: "ft",
    cell: "P4",
    body: "The screen the aircraft has to be over at the end of the takeoff distance. 50 ft for general aviation, 35 ft for transport jets.",
    typical: "50 ft for GA; 35 ft for transport-category comparison.",
    cite: "Raymer §17.5; Gudmundsson §17.3",
  },
];

const FORMULAS: Record<string, string> = {
  Q25: "Sg = ∫V dt, stopped at VLOF",
  B57: "Sg,closed + VLOF·trotation",
  S26: "VLOF = 1.1·VS",
  U26: "VLOF ÷ VS",
  P3: "V₂ = 1.2·VS",
  B71: "VTR = 1.15·VS",
  M17: "CL = 2W/(ρV²S)",
  N27: "ā = VLOF²/(2Sg)",
  N26: "t = VLOF/ā",
  S9: "TOEI = ηp·550·P·(Ne−1)/(Ne·V₂)",
  S7: "D₂ = ½ρV₂²SCD,TO",
  S11: "γOEI = asin((TOEI−D₂)/W)",
  B56: "Srotation = VLOF·trotation",
  B78: "R = 0.2156·VS²",
  B79: "STR = R·(T/W−D/W)",
  B80: "hTR = R·(1−cos γ)",
  B81: "Sclimb = (hobstacle−hTR)/tan γ",
};

const STEP_COLUMNS: Array<{
  label: string;
  unit?: string;
  read: (step: GroundRunStep) => number;
  digits: number;
}> = [
  { label: "#", read: (s) => s.iteration, digits: 0 },
  { label: "t", unit: "s", read: (s) => s.timeS, digits: 1 },
  { label: "V", unit: "ft/s", read: (s) => s.speedFps, digits: 2 },
  { label: "V", unit: "kt", read: (s) => s.speedKtas, digits: 2 },
  { label: "S", unit: "ft", read: (s) => s.distanceFt, digits: 1 },
  { label: "ηp", read: (s) => s.propEfficiency, digits: 3 },
  { label: "T", unit: "lbf", read: (s) => s.thrustLbf, digits: 0 },
  { label: "q", unit: "lbf/ft²", read: (s) => s.dynamicPressure, digits: 2 },
  { label: "L", unit: "lbf", read: (s) => s.liftLbf, digits: 0 },
  { label: "D", unit: "lbf", read: (s) => s.dragLbf, digits: 0 },
  { label: "μ(W−L)", unit: "lbf", read: (s) => s.frictionLbf, digits: 0 },
  { label: "a", unit: "ft/s²", read: (s) => s.accelerationFps2, digits: 3 },
];

export default function TakeOff() {
  const sheet = useTakeoffSheet();
  const { inputs } = sheet;

  const diameterEstimate = sheet.propellerDiameterEstimate;
  const propellerFields = PROPELLER_FIELDS.map((spec) =>
    spec.field === "propellerDiameterFt" && diameterEstimate
      ? {
          ...spec,
          body:
            `${spec.body} The selected engine's rated power gives a ` +
            `${nf(diameterEstimate.threeBladeFt, 2)} ft three-blade starting point. ` +
            `For three metal blades use ${nf(diameterEstimate.threeBladeMetalFt, 2)} ft. ` +
            (diameterEstimate.forwardSpeedKtas
              ? `The generic estimate gives Mach ${nf(diameterEstimate.threeBladeTipMach, 2)} at rated rpm and maximum sea-level speed.`
              : "Confirm maximum speed to check helical tip Mach."),
          typical:
            `Selected-engine power estimate: ${nf(diameterEstimate.powerRangeFt.minimum, 2)}–` +
            `${nf(diameterEstimate.powerRangeFt.maximum, 2)} ft for four-plus to two blades. ` +
            (diameterEstimate.metalCompositeTipDiameterFt.atMach075 === 0
              ? "Forward speed alone reaches Mach 0.75."
              : `Metal/composite Mach 0.75–0.80 at rated rpm corresponds to ` +
                `${nf(diameterEstimate.metalCompositeTipDiameterFt.atMach075, 2)}–` +
                `${nf(diameterEstimate.metalCompositeTipDiameterFt.atMach080, 2)} ft ${diameterEstimate.forwardSpeedKtas ? "at maximum sea-level speed" : "at rest"}.`),
        }
      : spec
  );
  const entrySpecs = [...propellerFields, ...RUN_FIELDS];
  const hasEntryErrors = entrySpecs.some((spec) =>
    Boolean(sheet.entryError(spec.field))
  );
  const inputIssues = takeoffInputIssues(inputs);
  const invalidFields = new Set(inputIssues.map(({ field }) => field));
  const canCalculate =
    !hasEntryErrors &&
    inputIssues.length === 0 &&
    sheet.waiting.length === 0;
  const result = useMemo(
    () => (canCalculate ? takeoff(inputs) : null),
    [canCalculate, inputs]
  );
  const warnings = useMemo(
    () => (result ? takeoffWarnings(inputs, result) : []),
    [inputs, result]
  );

  const carried: (Omit<CarriedSpec, "value"> & {
    field: keyof typeof inputs;
    value: number;
  })[] = [
    {
      field: "propEfficiencyCruise",
      resolved: sheet.upstreamResolved.sref,
      label: "Efficiency at cruise",
      value: inputs.propEfficiencyCruise,
      cell: "G16",
      origin: "SHEET 02",
      body: "Propeller efficiency at cruise, selected with the Sref propulsion requirements and shared with Cruise and Range.",
      typical: "About 0.75–0.80 fixed-pitch cruise; 0.80–0.86 constant-speed.",
      cite: "Gudmundsson §14.4–14.5",
    },
    {
      field: "propEfficiencyTakeoff",
      resolved: sheet.upstreamResolved.sref,
      label: "Efficiency on the run",
      value: inputs.propEfficiencyTakeoff,
      cell: "B28",
      origin: "SHEET 02",
      body: "Low-speed propeller-efficiency estimate selected with the Sref propulsion requirements. The closed ground-run and one-engine-inoperative field-length methods both use it.",
      typical:
        "0.45–0.50 fixed-pitch climb; 0.35–0.45 fixed-pitch cruise; 0.45–0.60 constant-speed.",
      cite: "Gudmundsson §17.3.2",
    },
    {
      field: "maxRatedPowerBhp",
      resolved: sheet.upstreamResolved.sref,
      label: "Installed power",
      unit: "bhp",
      value: inputs.maxRatedPowerBhp,
      cell: "M103",
      origin: "SHEET 02",
      body: sheet.engine
        ? `${sheet.engine.name} at ${sheet.engine.ratedHp} hp, times the engine count. A catalogue engine always carries some margin over the requirement, and that margin is real thrust.`
        : "No engine has been selected yet.",
    },
    {
      field: "engineCount",
      resolved: sheet.upstreamResolved.sref,
      label: "Engines",
      value: inputs.engineCount,
      cell: "K86",
      origin: "SHEET 02",
      body: "Installed engine count. Only the field length reads it, through the one-engine-out case.",
    },
    {
      field: "mtowLb",
      resolved: sheet.upstreamResolved.mtow,
      label: "Design weight",
      unit: "lb",
      value: inputs.mtowLb,
      cell: "D65",
      origin: "SHEET 01",
      body: "Maximum takeoff weight. Every distance on this sheet scales on it.",
    },
    {
      field: "wingAreaM2",
      resolved: sheet.upstreamResolved.sref,
      label: "Wing area",
      unit: "m²",
      value: inputs.wingAreaM2,
      cell: "H80",
      origin: "SHEET 02",
      body: "Reference area. Sets the liftoff speed and the drag through the roll.",
    },
    {
      field: "clMax",
      resolved: sheet.upstreamResolved.sref,
      label: "CL max",
      value: inputs.clMax,
      cell: "B10",
      origin: "SHEET 02",
      body: "Maximum lift coefficient with takeoff flap. Fixes the liftoff speed.",
    },
    {
      field: "stallSpeedKcas",
      resolved: sheet.upstreamResolved.sref,
      label: "Stall speed",
      unit: "kt",
      value: inputs.stallSpeedKcas,
      cell: "B11",
      origin: "SHEET 02",
      body: "Stall speed in the takeoff configuration. The transition is flown at 1.15 times it.",
    },
    {
      field: "cruiseSpeedKcas",
      resolved: sheet.upstreamResolved.sref,
      label: "Cruise speed",
      unit: "kt",
      value: inputs.cruiseSpeedKcas,
      cell: "G6",
      origin: "SHEET 02",
      body: "Cruise speed — one of the four points the thrust curve is fitted through.",
    },
    {
      field: "maxSpeedKcas",
      resolved: sheet.upstreamResolved.sref,
      label: "Top speed",
      unit: "kt",
      value: inputs.maxSpeedKcas,
      cell: "B14",
      origin: "SHEET 02",
      body: "Maximum level speed — the fastest point the thrust curve is pinned at.",
    },
    {
      field: "aspectRatio",
      resolved: sheet.upstreamResolved.sref,
      label: "Aspect ratio",
      value: inputs.aspectRatio,
      cell: "B17",
      origin: "SHEET 02",
      body: "Sets the induced drag factor, which the transition drag is built on.",
    },
    {
      field: "oswaldEfficiency",
      resolved: sheet.upstreamResolved.sref,
      label: "Span efficiency",
      value: inputs.oswaldEfficiency,
      cell: "M33",
      origin: "SHEET 06",
      body: "Oswald efficiency. With the aspect ratio it fixes the induced drag factor.",
    },
    {
      field: "cdMin",
      resolved: sheet.upstreamResolved.sref,
      label: "CD min",
      value: inputs.cdMin,
      cell: "E15",
      origin: "SHEET 07",
      body: "Parasite drag, clean. The transition drag is this plus the induced part.",
    },
    {
      field: "cdTakeoff",
      resolved: sheet.upstreamResolved.sref,
      label: "CD, takeoff",
      value: inputs.cdTakeoff,
      cell: "B26",
      origin: "SHEET 02",
      body: "Drag with the gear and flap penalty at the takeoff lift coefficient. Ground roll uses the induced drag at the entered ground attitude.",
    },
    {
      field: "groundFrictionCoefficient",
      resolved: sheet.upstreamResolved.sref,
      label: "Rolling friction",
      unit: "μ",
      value: inputs.groundFrictionCoefficient,
      cell: "B30",
      origin: "SHEET 02",
      body: "Brakes-off resistance between tyre and surface. It falls away through the roll as the wing takes the weight.",
    },
  ];

  const section = (
    key: SectionKey,
    title: string,
    specs: EntrySpec<EntryField>[]
  ) => (
    <InputSection
      open={sheet.openSections[key]}
      title={title}
      unresolved={specs.filter(({ field }) => sheet.entryError(field)).length}
      onToggle={(open) => sheet.toggleSection(key, open)}
    >
      {specs.map((spec) => (
        <SheetEntry key={spec.field} prefix="to" sheet={sheet} spec={spec} />
      ))}
    </InputSection>
  );

  const entries = (
    <>
      {section("propeller", "Propeller", propellerFields)}
      {section("run", "The run", RUN_FIELDS)}
      <InputSection
        open={sheet.openSections.carried}
        title="From other sheets"
        onToggle={(open) => sheet.toggleSection("carried", open)}
      >
        <CarriedList
          prefix="to"
          specs={carried.map((spec) => ({
            ...spec,
            value: nf(spec.value, 4),
            resolved: spec.resolved && !invalidFields.has(spec.field),
          }))}
        />
      </InputSection>
      <ResetButton onClick={sheet.reset}>Reset takeoff entries</ResetButton>
    </>
  );
  const estimates = entryEstimates(sheet, entrySpecs);

  if (result === null)
    return (
      <SheetFrame
        title="Takeoff"
        estimates={estimates}
        results={["Takeoff distance", "Ground run", "Liftoff speed"].map(
          (label) => ({ label, value: null })
        )}
        entries={entries}
      >
        <Blocked
          waiting={[...sheet.waiting, ...entryWaiting(sheet, entrySpecs)]}
          problems={inputIssues.map(({ message }) => message)}
        />
      </SheetFrame>
    );

  const methods: Array<[string, number, string, string]> = [
    [
      "Numerical integration",
      result.groundRunIntegratedFt,
      "Q25",
      "Steps the equation of motion forward half a second at a time and reads off the distance at the liftoff speed. The one to design to.",
    ],
    [
      "Equation of motion",
      result.groundRunWithRotationFt,
      "B57",
      "Closed solution with the forces held at the speed where they equal their average over the run, plus one second of rotation.",
    ],
    [
      "Rapid estimation",
      result.groundRunRapidFt,
      "B62",
      "A single expression calibrated for piston aircraft. A sanity check, not a design number.",
    ],
  ];

  const speeds: Reading[] = [
    [
      "Liftoff speed",
      `${nf(result.liftOffSpeedKtas, 1)} kt`,
      "S26",
      "Liftoff speed, 1.1 times the stall speed in the takeoff configuration.",
    ],
    [
      "Liftoff over stall speed",
      nf(result.liftOffSpeedRatio, 3),
      "U26",
      "How much margin over the stall the wheels leave the ground with.",
    ],
    [
      "Takeoff safety speed, V₂",
      `${nf(result.v2Fps / 1.688, 1)} kt`,
      "P3",
      "Takeoff safety speed, 1.2 times the stall speed. The field length is worked at it.",
    ],
    [
      "Transition speed",
      `${nf(result.transitionSpeedFps / 1.688, 1)} kt`,
      "B71",
      "Speed the pull-up onto the climb is flown at, 1.15 times the stall speed.",
    ],
    [
      "Lift coefficient",
      nf(result.clTakeoff, 3),
      "M17",
      "Lift coefficient the wing is making at liftoff.",
    ],
    [
      "Efficiency at liftoff",
      nf(result.propEfficiencyAtLiftOff, 3),
      "Q28",
      "Propeller efficiency the run has reached by the time the wheels leave.",
    ],
    [
      "Mean acceleration",
      q(result.meanAccelerationFps2, "ft/s²", 2),
      "N27",
      "Average acceleration through the roll, from the liftoff speed and the run assumed for it. Roughly a fifth of g.",
    ],
    [
      "Time to liftoff, assumed run",
      q(result.timeToLiftOffS, "s", 1),
      "N26",
      "How long the roll takes at that mean acceleration, over the run assumed in the rail.",
    ],
    [
      "Time to liftoff, calculated run",
      q(result.timeToLiftOffCheckS, "s", 1),
      "N28",
      "The same time over the ground run the integration produced. The two agreeing is what says the assumed run was a fair one.",
    ],
  ];

  const fieldLength: Reading[] = [
    [
      "Balanced field length",
      result.balancedFieldApplicable
        ? q(result.balancedFieldLengthFt, "ft")
        : "Not applicable",
      "R15",
      "Distance to either stop or continue after losing an engine at the decision speed. Runway has to be at least this long.",
    ],
    [
      "In metres",
      result.balancedFieldApplicable
        ? q(result.balancedFieldLengthM, "m")
        : "—",
      "R16",
      "The same length in metres.",
    ],
    [
      "Thrust, one engine out",
      result.balancedFieldApplicable
        ? q(result.thrustEngineOutLbf, "lbf")
        : "—",
      "S9",
      "What is left at the safety speed with one engine feathered.",
    ],
    [
      "Drag at the safety speed",
      `${nf(result.dragAtV2Lbf, 0)} lbf`,
      "S7",
      "Drag at the safety speed, in the takeoff configuration.",
    ],
    [
      "Second-segment angle",
      result.balancedFieldApplicable
        ? `${nf(result.climbAngleEngineOutRad * 57.3, 2)}°`
        : "—",
      "S11",
      "Climb angle available on one engine at the safety speed.",
    ],
  ];

  const transition: Reading[] = [
    [
      "Rotation",
      `${nf(result.rotationDistanceFt, 0)} ft`,
      "B56",
      "One second held at the liftoff speed while the nose comes up.",
    ],
    [
      "Transition radius",
      `${nf(result.transitionRadiusFt, 0)} ft`,
      "B78",
      "Radius of the pull-up, set by the load factor the transition is flown at.",
    ],
    [
      "Transition distance",
      `${nf(result.transitionDistanceFt, 0)} ft`,
      "B79",
      "Ground covered rounding onto the climb.",
    ],
    [
      "Height at end of it",
      `${nf(result.transitionHeightFt, 1)} ft`,
      "B80",
      "Height gained by the time the aircraft is on the climb line.",
    ],
    [
      "Climb angle",
      `${nf(result.climbAngleDeg, 2)}°`,
      "B77",
      "Angle the climb settles at, from the thrust left over after drag.",
    ],
    [
      "Climb to the obstacle",
      `${nf(result.climbDistanceFt, 0)} ft`,
      "B81",
      "Ground covered climbing the rest of the way to the screen height.",
    ],
  ];

  const run = result.groundRun;
  const thrust = run.map((step) => step.thrustLbf);
  const speed = run.map((step) => step.speedKtas);

  return (
    <SheetFrame
      title={`Takeoff over ${nf(inputs.obstacleHeightFt, 0)} ft takes ${q(
        result.totalDistanceFt,
        "ft"
      )}`}
      note={`The wheels leave the ground after ${q(
        result.groundRunIntegratedFt,
        "ft"
      )}, at ${q(result.liftOffSpeedKtas, "kt", 1)}.`}
      estimates={estimates}
      results={[
        {
          label: "Takeoff distance",
          value: q(result.totalDistanceFt, "ft"),
        },
        { label: "Ground run", value: q(result.groundRunIntegratedFt, "ft") },
        {
          label: "Balanced field",
          value: result.balancedFieldApplicable
            ? q(result.balancedFieldLengthFt, "ft")
            : "Not for one engine",
        },
        { label: "Liftoff speed", value: q(result.liftOffSpeedKtas, "kt", 1) },
      ]}
      entries={entries}
    >
      <Figure
        id="to-run-explainer"
        title="Airspeed and acceleration on the run"
        body="The ground run ends where airspeed reaches liftoff speed. Acceleration decreases as thrust falls and aerodynamic resistance rises."
        cite="Raymer §17.5"
      >
        <SheetChart
          label={`The aircraft reaches ${q(result.liftOffSpeedKtas, "kt", 1)} after ${q(result.groundRunIntegratedFt, "ft")}.`}
          x="Distance along the runway, ft"
          y="Airspeed, kt"
          right="Acceleration, ft/s²"
          lines={[
            {
              name: "Airspeed",
              x: run.map((step) => step.distanceFt),
              y: speed,
              main: true,
            },
            {
              name: "Acceleration",
              x: run.map((step) => step.distanceFt),
              y: run.map((step) => step.accelerationFps2),
              dash: "dash",
              right: true,
            },
            {
              name: "Liftoff",
              x: [result.groundRunIntegratedFt, result.groundRunIntegratedFt],
              y: [0, Math.max(...speed)],
              marker: true,
            },
          ]}
        />
      </Figure>

      <Figure
        id="to-thrust-explainer"
        title="Thrust and propeller efficiency"
        body="The fitted propeller model passes through static, cruise and maximum-speed conditions. Liftoff is the first point at which the integrated run reaches 1.1 times stall speed."
        cite="Gudmundsson §14.4; Raymer §17.5"
      >
        <SheetChart
          label="Thrust falls and propeller efficiency rises as the aircraft gathers speed."
          x="Airspeed, kt"
          y="Thrust, lb"
          right="Propeller efficiency"
          lines={[
            { name: "Thrust", x: speed, y: thrust, main: true },
            {
              name: "Efficiency",
              x: speed,
              y: run.map((step) => step.propEfficiency),
              dash: "dash",
              right: true,
            },
            {
              name: "Liftoff",
              x: [result.liftOffSpeedKtas, result.liftOffSpeedKtas],
              y: [0, Math.max(...thrust)],
              marker: true,
            },
          ]}
        />
      </Figure>

      <Panel
        id="to-methods-explainer"
        title="Ground run by three methods"
        hint={{
          body: "Numerical integration carries changing thrust, drag and rolling resistance through the run. The closed and rapid methods are independent checks with simplifying assumptions.",
          cite: "Gudmundsson §17.3.2; Raymer §17.5",
        }}
        flush
      >
        <table className={`${TABLE.table} text-left`}>
          <thead className={TABLE.head}>
            <tr>
              <th>Method</th>
              <th className="text-right">Ground run, ft</th>
              <th className="text-right">Against integration</th>
            </tr>
          </thead>
          <tbody className={TABLE.body}>
            {methods.map(([label, value, cell, body], index) => (
              <tr className={index === 0 ? TABLE.chosen : ""} key={label}>
                <td>
                  <span className="flex items-center gap-2">
                    {label}
                    <Hint
                      inputId={`to-method-${cell}`}
                      spec={{ label, cell, body, formula: FORMULAS[cell] }}
                    />
                  </span>
                </td>
                <td className="text-right">{nf(value, 0)}</td>
                <td className="text-right">
                  {index === 0
                    ? null
                    : `${value > result.groundRunIntegratedFt ? "+" : ""}${nf(
                        (100 * (value - result.groundRunIntegratedFt)) /
                          result.groundRunIntegratedFt,
                        0
                      )}%`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <div className="grid items-start gap-2 xl:grid-cols-2">
        <Panel title="Speeds">
          <Readings prefix="to-speed" rows={speeds} formulas={FORMULAS} />
        </Panel>
        <div className="grid gap-2">
          <Panel title="Rotation to the obstacle">
            <Readings prefix="to-tr" rows={transition} formulas={FORMULAS} />
            <dl className="m-0 border-t border-studio-fill">
              <ValueRow
                emphasis
                hint={{
                  cell: "B85",
                  formula:
                    "ground run + rotation + transition + climb to obstacle",
                  body: "Distance from brakes off to the obstacle height.",
                }}
                id="to-total"
                label="Total takeoff distance"
                value={q(result.totalDistanceFt, "ft")}
              />
            </dl>
          </Panel>
          <Panel title="Field length with one engine out">
            <Readings
              prefix="to-bfl"
              rows={fieldLength.filter(([, value]) => value !== "—")}
              formulas={FORMULAS}
            />
          </Panel>
        </div>
      </div>

      <Folded
        title={
          <>
            Every step of the integration
            <Hint
              inputId="to-integration-explainer"
              spec={{
                label: "Ground-run integration",
                body: result.reachesLiftOff
                  ? "Forward Euler at 0.5-second resolution. Forces use entry speed; the highlighted row interpolates the time and distance at liftoff."
                  : "Forward Euler at 0.5-second resolution. The run stopped when acceleration became negligible before liftoff speed.",
              }}
            />
          </>
        }
      >
        <div className="overflow-x-auto">
          <table
            className={`${TABLE.table} text-right [&_td]:whitespace-nowrap [&_td]:!px-3 [&_th]:!px-3`}
          >
            <thead className={TABLE.head}>
              <tr>
                {STEP_COLUMNS.map(({ label, unit }) => (
                  <th key={`${label}-${unit ?? "unitless"}`}>
                    {unit ? `${label}, ${unit}` : label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className={TABLE.body}>
              {run.map((step) => (
                <tr
                  className={
                    step.iteration === result.liftOffIteration
                      ? TABLE.chosen
                      : ""
                  }
                  key={step.iteration}
                >
                  {STEP_COLUMNS.map(({ label, unit, read, digits }) => (
                    <td key={`${label}-${unit ?? "unitless"}`}>
                      {nf(read(step), digits)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Folded>

      <Notes idPrefix="to" warnings={warnings} />
    </SheetFrame>
  );
}
