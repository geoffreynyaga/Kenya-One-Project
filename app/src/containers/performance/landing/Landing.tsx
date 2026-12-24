/*
 * Performance 05 — Landing. Obstacle to standstill, in four segments: the
 * glide down, the flare, the roll before the brakes bite, and the brake run.
 */
import { approachSpeedRatioAtom } from "../../../domain/atoms";
import { SheetChart } from "../../../components/chart/SheetChart";
import { Blocked } from "../../../components/sheet/Blocked";
import {
  DataTable,
  type DisplayColumn,
  type DisplayRow,
} from "../../../components/sheet/DataTable";
import { ResetButton } from "../../../components/sheet/EntryRow";
import { Hint, type HintSpec } from "../../../components/sheet/Hint";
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
  Readings,
  SheetEntry,
  type EntrySpec,
  type Reading,
} from "../../../components/sheet/SheetEntry";
import { SheetFrame } from "../../../components/sheet/SheetFrame";
import { ValueRow } from "../../../components/sheet/ValueRow";
import { landing, landingWarnings } from "./landingCompute";
import { landingInputIssues } from "./landingSchema";
import { useLandingSheet, type EntryField } from "./useLandingSheet";
import type { LandingResult } from "./utils";

/** No other sheet settles the approach speed ratio, so it is settled here. */
const SEED_FIELDS: SeedRowSpec[] = [
  {
    quantityKey: "approachSpeedRatio",
    atom: approachSpeedRatioAtom,
    label: "Approach speed ratio",
    cell: "G2",
    body: "Approach speed divided by landing stall speed. The same shared rule is used by the aileron control check.",
    typical: "1.3 for the certified approach margin; a shorter field trades margin for distance.",
  },
];

/** How finely the flare arc is drawn. A plotting choice, nothing more. */
const FLARE_ARC_POINTS = 16;

const nf = (value: number, digits = 2) => {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
};

const q = (value: number, unit: string, digits = 0) =>
  Number.isFinite(value) ? `${nf(value, digits)} ${unit}` : "—";

const RUNWAY_FIELDS: EntrySpec<EntryField>[] = [
  {
    field: "brakingFriction",
    label: "Braking friction",
    cell: "B3",
    body: "How hard the tyres bite with the brakes on. Higher than the free-rolling coefficient the takeoff run uses, and the single biggest thing between touchdown and a stop.",
    typical: "0.3 dry asphalt, 0.15 wet, 0.08 icy.",
    cite: "Gudmundsson, GA Aircraft Design, table 22-2.",
  },
  {
    field: "approachAngleDeg",
    label: "Approach angle",
    unit: "°",
    cell: "B4",
    body: "The path flown down to the flare. Steeper clears the obstacle sooner and shortens the approach, but there is less of the flare left to bleed the descent off.",
    typical: "3°, which is what an instrument glideslope is set to.",
  },
  {
    field: "obstacleHeightFt",
    label: "Obstacle height",
    unit: "ft",
    cell: "B10",
    body: "The height the landing distance is measured from. It is a certification basis rather than a property of the aircraft.",
    typical: "50 ft for general aviation; 35 ft for transport category.",
  },
];

const CONFIGURATION_FIELDS: EntrySpec<EntryField>[] = [
  {
    field: "clMaxLanding",
    label: "CL max, landing",
    cell: "B9",
    body: "Maximum lift coefficient in the landing configuration. It sets the landing stall speed, so every approach and touchdown speed depends on it.",
    typical: "Confirm from the selected high-lift configuration and its aerodynamic evidence.",
  },
  {
    field: "landingLiftCoefficient",
    label: "CL, landing roll",
    cell: "B8",
    body: "Lift coefficient held through the landing roll. Lift reduces the normal force available to the brakes; spoilers or flap retraction reduce it after touchdown.",
  },
  {
    field: "landingDragCoefficient",
    label: "CD, landing",
    cell: "B7",
    body: "Drag coefficient in the landing configuration. Aerodynamic drag assists the brakes during the ground roll.",
  },
];

const IDLE_FIELDS: EntrySpec<EntryField>[] = [
  {
    field: "idlePowerBhp",
    label: "Power at idle",
    unit: "bhp",
    optional: true,
    cell: "B6",
    body: "Shaft power the engine is still making with the throttle closed. Leave it empty unless it has been measured — there is no neutral value, and one carried over from a larger engine will push harder than the brakes hold.",
  },
  {
    field: "idlePropEfficiency",
    label: "Propeller efficiency at idle",
    optional: true,
    cell: "B5",
    body: "Propeller efficiency at touchdown speed with the throttle closed. Low, because the blades are pitched for cruise and the aircraft is barely moving.",
    typical: "0.3–0.5 when it is known at all.",
  },
];

interface CarriedSpec extends HintSpec {
  key: string;
  value: number;
  unit?: string;
  digits?: number;
}

const SPEED_LABELS: Record<string, [string, string]> = {
  reference: [
    "Approach",
    "Approach speed at the confirmed multiple of landing stall speed. What is flown down the glideslope.",
  ],
  flare: [
    "Flare",
    "Speed the round-out is begun at. The same as the approach speed, since the flare is where the deceleration starts.",
  ],
  touchdown: [
    "Touchdown",
    "Speed at the wheels, 1.1 times the landing stall — fast enough to leave a margin, slow enough not to float.",
  ],
  brake: [
    "Brakes on",
    "Speed the brakes are first applied at. The same as touchdown, since the free roll is flown at constant speed.",
  ],
};

/** The landing profile as a side view: height against ground covered. */
function profile(
  result: LandingResult,
  obstacleHeightFt: number,
  angleDeg: number
) {
  const angleRad = (angleDeg * Math.PI) / 180;
  const flareEnd = result.approachDistanceFt + result.flareDistanceFt;

  const arc = Array.from({ length: FLARE_ARC_POINTS }, (_, index) => {
    const phi = angleRad * (1 - index / (FLARE_ARC_POINTS - 1));
    return {
      x: flareEnd - result.flareRadiusFt * Math.sin(phi),
      y: result.flareRadiusFt * (1 - Math.cos(phi)),
    };
  });

  return {
    air: [
      { x: 0, y: obstacleHeightFt },
      { x: result.approachDistanceFt, y: result.flareHeightFt },
      ...arc,
    ],
    flareEnd,
  };
}

export default function Landing() {
  const sheet = useLandingSheet();
  const { inputs } = sheet;

  const allEntryFields = [
    ...RUNWAY_FIELDS,
    ...CONFIGURATION_FIELDS,
    ...IDLE_FIELDS,
  ];
  const issues = landingInputIssues(inputs);
  const unsettled = entryWaiting(sheet, allEntryFields);
  const seeds = useSeedEstimates(SEED_FIELDS);
  let computation: {
    result: LandingResult | null;
    error: string | null;
  } = { result: null, error: null };
  if (
    sheet.waiting.length === 0 &&
    issues.length === 0 &&
    unsettled.length === 0
  ) {
    try {
      computation = { result: landing(inputs), error: null };
    } catch (error) {
      computation = {
        result: null,
        error:
          error instanceof Error
            ? error.message
            : "No physical landing solution exists.",
      };
    }
  }
  const { result } = computation;

  const carried: CarriedSpec[] = [
    {
      key: "mtowLb",
      label: "Maximum takeoff weight",
      unit: "lb",
      value: inputs.mtowLb,
      digits: 0,
      cell: "take-off!P9",
      origin: "SHEET 01",
      body: "The mission's maximum takeoff weight. Landing weight is derived from it after subtracting the confirmed mission fuel fraction.",
    },
    {
      key: "fuelFraction",
      label: "Mission fuel fraction",
      unit: "% MTOW",
      value: 100 * inputs.fuelFraction,
      digits: 2,
      cell: "MTOW!B17",
      origin: "SHEET 01",
      body: "Fuel carried for the selected mission as a fraction of maximum takeoff weight. Landing derives the post-burn weight from this choice.",
    },
    {
      key: "wingArea",
      label: "Wing area",
      unit: "ft²",
      value: inputs.wingAreaFt2,
      digits: 2,
      cell: "take-off!R10",
      origin: "SHEET 02",
      body: "Reference area, for the lift and drag on the roll.",
    },
    {
      key: "propellerDiameterFt",
      label: "Propeller diameter",
      unit: "ft",
      value: inputs.propellerDiameterFt,
      digits: 2,
      cell: "take-off!C8",
      origin: "TAKE-OFF",
      body: "Sets the disc the static thrust is worked over, which is what the idle thrust is a fraction of.",
    },
    {
      key: "hubDiameterRatio",
      label: "Spinner ratio",
      value: inputs.hubDiameterRatio,
      digits: 2,
      cell: "take-off!C11",
      origin: "TAKE-OFF",
      body: "Spinner diameter over propeller diameter. It blanks off the middle of the disc.",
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
  ];

  const section = (
    key: "runway" | "configuration",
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
        <SheetEntry key={spec.field} prefix="ld" sheet={sheet} spec={spec} />
      ))}
    </InputSection>
  );
  const entries = (
    <>
      {section("runway", "Runway and approach", RUNWAY_FIELDS)}
      {section("configuration", "Landing configuration", CONFIGURATION_FIELDS)}
      <InputSection
        open={sheet.openSections.idle}
        title="Idle thrust, if known"
        onToggle={(open) => sheet.toggleSection("idle", open)}
      >
        {IDLE_FIELDS.map((spec) => (
          <SheetEntry key={spec.field} prefix="ld" sheet={sheet} spec={spec} />
        ))}
        <p className="m-0 px-5 pb-2 pt-1 text-small text-ink-muted">
          Leave both empty to use one twentieth of static thrust. Enter both
          only when the selected engine and propeller support them.
        </p>
      </InputSection>
      <InputSection
        open={sheet.openSections.seeded}
        provisional={seeds.length}
        title="Approach speed"
        onToggle={(open) => sheet.toggleSection("seeded", open)}
      >
        {SEED_FIELDS.map((spec) => (
          <SeedRow idPrefix="ld-seed" key={spec.quantityKey} spec={spec} />
        ))}
      </InputSection>
      <InputSection
        open={sheet.openSections.carried}
        title="From other sheets"
        onToggle={(open) => sheet.toggleSection("carried", open)}
      >
        <CarriedList
          prefix="ld"
          specs={carried.map((spec) => ({
            ...spec,
            value: nf(spec.value, spec.digits ?? 4),
            resolved: sheet.quantityStatus(spec.key) === "confirmed",
          }))}
        />
      </InputSection>
      <ResetButton onClick={sheet.reset}>Reset landing entries</ResetButton>
    </>
  );
  const estimates = [...entryEstimates(sheet, allEntryFields), ...seeds];

  if (result === null)
    return (
      <SheetFrame
        title="Landing"
        estimates={estimates}
        results={["Landing distance", "Ground roll", "Approach speed"].map(
          (label) => ({ label, value: null })
        )}
        entries={entries}
      >
        <Blocked
          waiting={[...sheet.waiting, ...unsettled]}
          problems={[
            ...issues.map((issue) => issue.message),
            ...(computation.error ? [computation.error] : []),
          ]}
        />
      </SheetFrame>
    );

  const warnings = landingWarnings(inputs, result);

  const touchdown = result.speeds.find((speed) => speed.key === "touchdown")!;
  const reference = result.speeds.find((speed) => speed.key === "reference")!;

  const segments: Array<[string, number, string, string]> = [
    [
      "Approach, from the obstacle",
      result.approachDistanceFt,
      "G8",
      "Straight glide from the obstacle down to the height the flare is begun at, on the approach angle.",
    ],
    [
      "Flare",
      result.flareDistanceFt,
      "G9",
      "The arc that turns a descent into a level touchdown. Its size follows from the load factor pulled to fly it.",
    ],
    [
      "Free roll",
      result.freeRollDistanceFt,
      "G10",
      "One second at touchdown speed, before the brakes bite. It is a second of the pilot's reaction, not of the aircraft.",
    ],
    [
      "Brake run",
      result.brakingUsed.distanceFt,
      "G11",
      "From the brakes going on to a standstill, with friction, drag and whatever thrust the propeller is still making all working at once.",
    ],
  ];

  const flare: Reading[] = [
    [
      "Flare radius",
      q(result.flareRadiusFt, "ft", 0),
      "G7",
      "The arc the aircraft comes round on. It follows from the speed the flare is flown at and the load factor pulled.",
    ],
    [
      "Load factor in the flare",
      nf(result.flareLoadFactor, 3),
      "G7",
      "Nine-tenths of maximum lift at 1.2 times the stall speed. Under a third of a g above level flight, which is what round-out feels like.",
    ],
    [
      "Flare height",
      q(result.flareHeightFt, "ft", 2),
      "G7",
      "How high the round-out is started. Low, which is why it is judged by eye rather than by instrument.",
    ],
  ];

  const forces: Reading[] = [
    [
      "Landing weight",
      q(result.landingWeightLb, "lb", 0),
      "B2",
      "Weight at touchdown after the confirmed mission fuel fraction is removed from maximum takeoff weight.",
    ],
    [
      "Lift on the brake run",
      q(result.liftLbf, "lbf", 0),
      "M2",
      "Lift still being made at the mean braking speed. Every pound of it is a pound the brakes cannot press onto the runway.",
    ],
    [
      "Drag on the brake run",
      q(result.dragLbf, "lbf", 0),
      "M3",
      "Airframe drag at the same speed, helping to stop the aircraft.",
    ],
    [
      "Static thrust",
      q(result.staticThrustLbf, "lbf", 0),
      "take-off!C13",
      "Thrust on the brakes at full power. The idle figure is a fraction of it.",
    ],
    [
      "Thrust at idle",
      q(result.brakingUsed.thrustLbf, "lbf", 1),
      "M4",
      "What the propeller is still pushing with while the brakes work. It lengthens the roll.",
    ],
    [
      "Net retarding force",
      q(result.brakingUsed.netForceLbf, "lbf", 0),
      "G11",
      "Thrust less drag less friction, at the mean braking speed. Negative decelerates; positive means it never stops.",
    ],
  ];

  const view = profile(
    result,
    inputs.obstacleHeightFt,
    inputs.approachAngleDeg
  );

  const segmentColumns: DisplayColumn[] = [
    { id: "segment", header: "Segment" },
    { id: "distance", header: "Distance, ft" },
    { id: "share", header: "Share, %" },
  ];
  const segmentRows: DisplayRow[] = [
    ...segments.map(([label, value, cell, body]) => ({
      id: cell,
      cells: {
        segment: (
          <span className="inline-flex items-center gap-2">
            {label}
            <Hint
              inputId={`ld-seg-${cell}`}
              spec={{ label, body, cell }}
            />
          </span>
        ),
        distance: nf(value, 0),
        share: nf((100 * value) / result.totalDistanceFt, 1),
      },
    })),
    {
      id: "total",
      chosen: true,
      cells: {
        segment: "Total, from the obstacle",
        distance: nf(result.totalDistanceFt, 0),
        share: "100.0",
      },
    },
    {
      id: "ground-roll",
      cells: {
        segment: "Ground roll, from touchdown",
        distance: nf(result.groundRollFt, 0),
        share: nf((100 * result.groundRollFt) / result.totalDistanceFt, 1),
      },
    },
  ];

  const mark = (name: string, at: number) => ({
    name,
    x: [at, at],
    y: [0, inputs.obstacleHeightFt],
    marker: true,
  });
  return (
    <SheetFrame
      title={`Landing over ${nf(inputs.obstacleHeightFt, 0)} ft takes ${q(
        result.totalDistanceFt,
        "ft"
      )}`}
      note={`The wheels touch at ${q(touchdown.kcas, "kt", 1)}, and the aircraft stops ${q(
        result.groundRollFt,
        "ft"
      )} later.`}
      estimates={estimates}
      results={[
        { label: "Landing distance", value: q(result.totalDistanceFt, "ft") },
        { label: "Ground roll", value: q(result.groundRollFt, "ft") },
        { label: "Approach speed", value: q(reference.kcas, "kt", 1) },
        { label: "Touchdown speed", value: q(touchdown.kcas, "kt", 1) },
      ]}
      entries={entries}
    >
      <Figure
        id="ld-profile-explainer"
        title="The landing from the obstacle to a stop"
        body="The glide is straight until the flare, a circular arc sized by the load factor the pilot pulls. Braking friction and leftover thrust mostly change the last segment."
      >
        <SheetChart
          label={`The aircraft touches down after ${q(view.flareEnd, "ft")} and stops at ${q(result.totalDistanceFt, "ft")}.`}
          x="Distance from the obstacle, ft"
          y="Height, ft"
          lines={[
            {
              name: "Stop",
              x: [...view.air.map(({ x }) => x), result.totalDistanceFt],
              y: [...view.air.map(({ y }) => y), 0],
              main: true,
            },
            mark("Flare", result.approachDistanceFt),
            mark("Touchdown", view.flareEnd),
            mark("Brakes on", view.flareEnd + result.freeRollDistanceFt),
          ]}
        />
      </Figure>

      <Panel title="Distance by segment" flush>
        <DataTable columns={segmentColumns} rows={segmentRows} />
      </Panel>

      <div className="grid items-start gap-2 xl:grid-cols-2">
        <div className="grid gap-2">
          <Panel title="Speeds">
            <dl className="m-0">
              <ValueRow
                hint={{
                  body: "Stall speed at the landing weight and the confirmed maximum lift coefficient. Every landing speed is derived from it.",
                  cell: "B9",
                  formula: "√(2·Wlanding ÷ (ρ₀·S·CLmax,landing))",
                }}
                id="ld-speed-stall"
                label="Landing stall"
                value={q(inputs.stallSpeedLandingKcas, "kt", 2)}
              />
              {result.speeds.map((entry) => {
                const [label, body] = SPEED_LABELS[entry.key];
                return (
                  <ValueRow
                    hint={{ cell: "F2", body }}
                    id={`ld-speed-${entry.key}`}
                    key={entry.key}
                    label={label}
                    note={`${nf(entry.fps, 1)} ft/s`}
                    value={q(entry.kcas, "kt", 2)}
                  />
                );
              })}
            </dl>
          </Panel>
          <Panel title="The flare">
            <Readings prefix="ld-flare" rows={flare} />
          </Panel>
        </div>
        <div className="grid gap-2">
          <Panel title="Forces on the brake run">
            <Readings
              prefix="ld-force"
              rows={forces}
              formulas={{ B2: "MTOW · (1 − fuel fraction)" }}
            />
          </Panel>
          {result.braking.length > 1 ? (
            <Panel title="Brake run by both thrust estimates">
              <dl className="m-0">
                <ValueRow
                  hint={{
                    cell: "G11",
                    body: "Idle thrust worked from the shaft power and propeller efficiency entered on this sheet. The totals use it when both are given.",
                  }}
                  id="ld-brake-idle"
                  label="From idle shaft power"
                  value={q(result.braking[0].distanceFt, "ft", 0)}
                />
                <ValueRow
                  hint={{
                    cell: "K11",
                    body: "Idle thrust taken as a twentieth of static thrust. Used when idle power and propeller efficiency are not known.",
                  }}
                  id="ld-brake-static"
                  label="From static thrust"
                  value={q(result.braking[1].distanceFt, "ft", 0)}
                />
              </dl>
            </Panel>
          ) : null}
        </div>
      </div>

      <Notes idPrefix="ld" warnings={warnings} />
    </SheetFrame>
  );
}
