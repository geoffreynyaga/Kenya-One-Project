/*
 * The rudder: sized to hold the aircraft straight with an engine out, and to
 * land it in a crosswind.
 */
import { useAtomValue } from "jotai";
import { useMemo, type ReactNode } from "react";

import { Drawing, LINE } from "../../../components/chart/Drawing";
import { SheetChart } from "../../../components/chart/SheetChart";
import { DataTable } from "../../../components/sheet/DataTable";
import {
  NumberEntry,
  ResetButton,
  type RowSpec,
} from "../../../components/sheet/EntryRow";
import { Folded } from "../../../components/sheet/Folded";
import type { HintSpec } from "../../../components/sheet/Hint";
import { InputSection } from "../../../components/sheet/InputSection";
import { Figure, Notes, Panel } from "../../../components/sheet/Panel";
import { RudderReferenceGuide } from "../../../components/sheet/RudderReferenceGuide";
import {
  CarriedList,
  Readings,
  type Reading,
} from "../../../components/sheet/SheetEntry";
import { SheetFrame } from "../../../components/sheet/SheetFrame";
import {
  horizontalTailAreaM2Atom,
  horizontalTailAspectRatioAtom,
  horizontalTailTaperAtom,
  taperRatioAtom,
} from "../../../domain/atoms";
import { ControlEffectivenessGuide } from "../ControlEffectivenessGuide";
import { rudder, rudderWarnings } from "./rudderCompute";
import {
  EntryField,
  FinField,
  SectionKey,
  useRudderSheet,
} from "./useRudderSheet";
import { RAYMER_RUDDER_MARGIN_DEG, RudderInputs, RudderResult } from "./utils";

const DEG_PER_RAD = 180 / Math.PI;

const nf = (value: number, digits = 2) => {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
};

const q = (value: number, unit: string, digits = 0) =>
  Number.isFinite(value)
    ? `${nf(value, digits)}${unit === "°" ? "" : " "}${unit}`
    : "—";

const CRAB_COLUMNS = [
  { id: "crab", header: "Crab angle, °" },
  { id: "rudder", header: "Rudder, °" },
  { id: "left", header: "Yawing moment left over, N·m" },
];

type Entry<Field> = RowSpec & { field: Field };

interface CarriedValue extends HintSpec {
  value: number;
  unit?: string;
  digits?: number;
}

/** Shared values nobody else owns yet: this is the only sheet that draws the fin. */
const FIN_FIELDS: Entry<FinField>[] = [
  {
    field: "verticalTailAreaM2",
    label: "Fin area",
    unit: "m²",
    cell: "B2",
    body: "Vertical tail area. The rudder is a fraction of it, and both cases scale with it.",
  },
  {
    field: "verticalTailAspectRatio",
    label: "Fin aspect ratio",
    cell: "K3",
    body: "With the area it sets the height of the fin. It is low, which is why a fin lifts much less per degree than a wing.",
    typical: "1.2 to 1.8.",
  },
  {
    field: "verticalTailTaper",
    label: "Fin taper",
    cell: "K8",
    body: "Fin tip chord over root chord. It sets the sweep of the leading edge in the drawing.",
    typical: "0.7 to 0.9.",
  },
  {
    field: "finSectionLiftSlopePerDeg",
    label: "Fin section lift slope",
    unit: "1/°",
    cell: "N3",
    body: "Lift per degree of the fin's airfoil section, usually a symmetric one.",
    typical: "0.10 to 0.11 per degree.",
  },
];

const SURFACE_FIELDS: Entry<EntryField>[] = [
  {
    field: "chordFraction",
    label: "Chord",
    unit: "of fin chord",
    cell: "G11",
    body: "Rudder chord as a fraction of the fin's. The effectiveness below is read from a chart at this value.",
    typical: "0.25 to 0.40.",
  },
  {
    field: "spanFraction",
    label: "Span",
    unit: "of fin span",
    cell: "E11",
    body: "How much of the fin height the rudder covers. Usually all of it, since nothing else on the fin needs room.",
    typical: "0.9 to 1.0.",
  },
  {
    field: "tauEffectiveness",
    label: "Effectiveness, τ",
    cell: "E12",
    body: "How much of a whole-fin change of angle the rudder is worth.",
    typical: "0.45 to 0.60 for a chord near a third.",
    cite: "Sadraey, Aircraft Design, figure 12.12.",
  },
  {
    field: "maxDeflectionDeg",
    label: "Largest deflection",
    unit: "°",
    cell: "H33",
    body: "How far the rudder moves to either side. Both cases are checked against it.",
    typical: "30°.",
    cite: "FAR Part 23.",
  },
];

const CASE_FIELDS: Entry<EntryField>[] = [
  {
    field: "crosswindKnots",
    label: "Crosswind",
    unit: "kt",
    cell: "E2",
    body: "The crosswind the aircraft must be able to land in.",
    typical: "15 to 25 kt.",
  },
  {
    field: "sideDragCoefficient",
    label: "Side drag coefficient",
    cell: "E10",
    body: "Drag coefficient of the fuselage seen from the side. It turns the crosswind into a force.",
    typical: "0.6 to 0.9.",
  },
  {
    field: "crosswindArmM",
    label: "Crosswind arm",
    unit: "m",
    cell: "E8",
    body: "How far behind the center of gravity the crosswind force acts. The rudder has to yaw against it.",
  },
  {
    field: "sidewashSlope",
    label: "Sidewash slope",
    cell: "B6",
    body: "How much the fuselage bends the flow before the fin sees it. Zero means it is ignored.",
  },
  {
    field: "yawInterferenceFactor",
    label: "Fuselage effect on yaw stiffness",
    cell: "E15",
    body: "How much of the fin's yaw stiffness is left behind the fuselage.",
    typical: "0.7 to 0.8.",
  },
  {
    field: "sideForceInterferenceFactor",
    label: "Fuselage effect on side force",
    cell: "G15",
    body: "How much the fuselage adds to the fin's side force.",
    typical: "1.2 to 1.4.",
  },
  {
    field: "yawMomentAtZero",
    label: "Yawing moment, no sideslip",
    cell: "B7",
    body: "Any yawing moment coefficient the aircraft has with everything centered. Zero for a symmetric aircraft.",
  },
];

/** The fin from the side, to scale, with the trailing edge upright. Sadraey, figure 12.25. */
function FinDrawing({
  inputs,
  result,
}: {
  inputs: RudderInputs;
  result: RudderResult;
}) {
  const { rootChordM: root, spanM: height } = result.fin;
  const { rudderChordM: chord, rudderSpanM: span } = result;
  const tip = root * inputs.verticalTailTaper;
  if (!(root > 0) || !(height > 0)) return null;

  const sweep = root - tip;
  const nose = Math.min(tip * 0.22, height * 0.12);
  const boom = height * 0.2;
  const left = -root * 1.6;
  const right = root * 3.4;

  return (
    <Figure
      id="rudder-fin"
      title="Fin and rudder"
      body="The fin from the side with the nose on the left. The fin and the rudder are to scale. The rear fuselage is only there to show where they sit."
    >
      <div className="max-w-[640px]">
        <Drawing
          label="Fin from the side with the rudder on its trailing edge"
          box={[left, -height * 1.2, right - left, height * 1.2 + boom * 1.9]}
          labels={[
            {
              text: `Fin ${q(height, "m", 2)} high, ${q(result.fin.meanChordM, "m", 2)} mean chord`,
              x: root * 0.45,
              y: -height * 1.1,
            },
            {
              text: `Rudder ${q(span, "m", 2)} by ${q(chord, "m", 2)}`,
              x: root * 1.08,
              y: -span / 2,
              anchor: "start",
            },
          ]}
        >
          <path
            {...LINE}
            className="text-ink-faint"
            d={`M ${left},${-boom * 0.35} C ${left * 0.6},${-boom * 0.2} ${-root * 0.3},0 0,0 H ${root - chord} C ${root * 1.02},0 ${root * 1.08},${boom * 0.3} ${root * 0.98},${boom * 0.45} C ${root * 0.7},${boom * 0.9} ${left * 0.4},${boom * 1.6} ${left},${boom * 1.75}`}
          />
          <path
            {...LINE}
            className="fill-studio-panel text-ink-muted"
            d={`M ${-root * 0.35},0 Q ${-root * 0.05},${-height * 0.04} ${sweep * 0.14},${-height * 0.14} L ${sweep - (sweep * nose) / height},${-(height - nose)} Q ${sweep},${-height} ${sweep + nose},${-height} H ${root} V 0 Z`}
            strokeLinejoin="round"
          />
          <path
            {...LINE}
            className="fill-studio-fill text-ink"
            d={`M ${root - chord},0 V ${-span} H ${root - chord * 0.15} Q ${root},${-span} ${root},${-span + chord * 0.15} V 0 Z`}
            strokeLinejoin="round"
            strokeWidth="2.5"
          />
        </Drawing>
      </div>
    </Figure>
  );
}

/** A straight tapered surface from above, with its quarter chord square to the fuselage. */
const planform = (x: number, span: number, meanChord: number, taper: number) => {
  const root = (2 * meanChord) / (1 + taper);
  const tip = root * taper;
  const semi = span / 2;
  return `M ${x - root / 4},0 L ${x - tip / 4},${-semi} H ${x + tip * 0.75} L ${x + root * 0.75},0 L ${x + tip * 0.75},${semi} H ${x - tip / 4} Z`;
};

/** Both cases on one view from above, with the center of gravity at the origin. */
function YawDrawing({
  inputs,
  result,
}: {
  inputs: RudderInputs;
  result: RudderResult;
}) {
  const { finArmM, crosswindArmM, wingspanM, engineOffsetM } = inputs;
  const { fuselageLengthM: length, meanChordM: chord } = inputs;
  const wingTaper = useAtomValue(taperRatioAtom);
  const tailArea = useAtomValue(horizontalTailAreaM2Atom);
  const tailAspect = useAtomValue(horizontalTailAspectRatioAtom);
  const tailTaper = useAtomValue(horizontalTailTaperAtom);
  if (!(length > 0) || !(finArmM > 0) || !(wingspanM > 0)) return null;

  const tail = finArmM + result.fin.meanChordM * 0.75;
  const nose = tail - length;
  const half = (inputs.fuselageSideAreaM2 / length) * 0.45;
  const semi = wingspanM / 2;
  const tailSpan = Math.sqrt(tailArea * tailAspect);
  const lead = -chord * 0.25;
  const engine = engineOffsetM / 2;
  const force = length * 0.14;
  const head = length * 0.016;
  // The side arrows reach past the tailplane, so their names stay clear of it.
  const reach = Math.max(tailSpan / 2, half + force) + length * 0.03;
  const row = semi * 0.62;
  const left = nose - length * 0.12;
  const right = tail + length * 0.36;

  const engineAt = (y: number) =>
    `M ${lead - chord * 0.55},${y - half * 0.42} Q ${lead - chord * 0.75},${y} ${lead - chord * 0.55},${y + half * 0.42} L ${lead + chord * 0.35},${y + half * 0.36} V ${y - half * 0.36} Z`;
  const upright = (x: number, y: number, by: number) =>
    `M ${x},${y} v ${by} m ${-head},${-Math.sign(by) * head * 1.6} l ${head},${Math.sign(by) * head * 1.6} l ${head},${-Math.sign(by) * head * 1.6}`;
  const measure = (to: number, y: number) =>
    `M 0,${y} H ${to} M 0,${y - head} v ${head * 2} M ${to},${y - head} v ${head * 2}`;

  return (
    <Figure
      id="rudder-forces"
      title="Forces that turn the aircraft"
      body="Seen from above with the nose on the left. The aircraft and the distances are to scale, the arrows show directions only. The crosswind pushes behind the center of gravity, so it swings the nose into the wind. With one engine out, the other turns the nose toward the dead side, and the rudder force shown holds it straight."
    >
      <div className="max-w-[640px]">
        <Drawing
          label="Aircraft from above with the crosswind, the thrust of one engine and the rudder force, and their distances from the center of gravity"
          box={[left, -semi * 1.04, right - left, semi * 2.08]}
          labels={[
            {
              text: `Crosswind ${q(result.crosswindForceN, "N")}`,
              x: crosswindArmM - head * 3,
              y: reach + length * 0.05,
              anchor: "start",
            },
            {
              text: `Fin arm ${q(finArmM, "m", 2)}`,
              x: finArmM + head * 2,
              y: row,
              anchor: "start",
            },
            {
              text: `Crosswind arm ${q(crosswindArmM, "m", 2)}`,
              x: crosswindArmM + head * 2,
              y: row * 1.22,
              anchor: "start",
            },
            ...(engine > 0
              ? [
                  {
                    text: `Thrust ${q(inputs.thrustN / 2, "N")}`,
                    x: lead - chord * 0.75 - force * 0.5,
                    y: engine + length * 0.05,
                  },
                  {
                    text: "Rudder force",
                    x: finArmM,
                    y: -reach - length * 0.05,
                  },
                ]
              : []),
          ]}
        >
          <path
            {...LINE}
            className="fill-studio-panel text-ink-muted"
            d={`${planform(0, wingspanM, chord, wingTaper)} ${planform(finArmM, tailSpan, tailArea / tailSpan, tailTaper)}`}
            strokeLinejoin="round"
          />
          {engine > 0 ? (
            <path
              {...LINE}
              className="fill-studio-panel text-ink-muted"
              d={`${engineAt(-engine)} ${engineAt(engine)}`}
              strokeLinejoin="round"
            />
          ) : null}
          <path
            {...LINE}
            className="fill-studio-panel text-ink-muted"
            d={`M ${nose},0 C ${nose},${-half * 0.8} ${nose + length * 0.14},${-half} ${nose + length * 0.26},${-half} C ${nose + length * 0.62},${-half} ${tail - length * 0.1},${-half * 0.35} ${tail},0 C ${tail - length * 0.1},${half * 0.35} ${nose + length * 0.62},${half} ${nose + length * 0.26},${half} C ${nose + length * 0.14},${half} ${nose},${half * 0.8} ${nose},0 Z`}
          />
          <path
            {...LINE}
            className="text-ink-faint"
            d={`${measure(finArmM, row)} ${measure(crosswindArmM, row * 1.22)} M 0,0 V ${row * 1.22}`}
          />
          <path
            {...LINE}
            className="text-ink"
            d={`M ${tail - result.fin.meanChordM},0 H ${tail}`}
            strokeWidth="4"
          />
          <circle className="fill-ink" cx={0} cy={0} r={head} />
          <path
            {...LINE}
            className="text-ink"
            d={[
              upright(crosswindArmM, reach, half + head - reach),
              engine > 0
                ? `${upright(finArmM, 0, -reach)} M ${lead - chord * 0.75},${engine} h ${-force} m ${head * 1.6},${-head} l ${-head * 1.6},${head} l ${head * 1.6},${head}`
                : "",
            ].join(" ")}
            strokeWidth="2"
          />
        </Drawing>
      </div>
    </Figure>
  );
}

export default function Rudder() {
  const sheet = useRudderSheet();
  const { inputs } = sheet;

  const result = useMemo(() => rudder(inputs), [inputs]);
  const warnings = useMemo(
    () => rudderWarnings(inputs, result),
    [inputs, result]
  );

  const carried: CarriedValue[] = [
    {
      label: "Fin arm",
      unit: "m",
      value: inputs.finArmM,
      digits: 3,
      cell: "E3",
      origin: "CONTROL 01",
      body: "Wing quarter chord to fin quarter chord, chosen on Tail arm. Everything the rudder does works through it.",
    },
    {
      label: "Fin efficiency",
      value: inputs.finEfficiency,
      digits: 3,
      cell: "B5",
      origin: "AIRFRAME",
      body: "How much of the free-stream dynamic pressure reaches the fin.",
    },
    {
      label: "Wing area",
      unit: "m²",
      value: inputs.wingAreaM2,
      digits: 3,
      cell: "Aileron!B7",
      origin: "SHEET 02",
      body: "Reference area. Every coefficient here is divided by it.",
    },
    {
      label: "Wingspan",
      unit: "m",
      value: inputs.wingspanM,
      digits: 3,
      cell: "Aileron!B13",
      origin: "SHEET 02",
      body: "The length every yawing moment is made dimensionless on.",
    },
    {
      label: "Stall speed",
      unit: "m/s",
      value: inputs.stallSpeedMps,
      digits: 3,
      cell: "Aileron!D10",
      origin: "SHEET 02",
      body: "The approach is flown a tenth above it, and the engine failure is taken at eight tenths of it.",
    },
    {
      label: "Fuselage side area",
      unit: "m²",
      value: inputs.fuselageSideAreaM2,
      digits: 3,
      cell: "B9",
      origin: "AIRFRAME",
      body: "What the crosswind pushes on. With the fin it makes the total side area.",
    },
    {
      label: "Fuselage length",
      unit: "m",
      value: inputs.fuselageLengthM,
      digits: 2,
      cell: "B12",
      origin: "AIRFRAME",
      body: "Places the center of the side area.",
    },
    {
      label: "Thrust",
      unit: "N",
      value: inputs.thrustN,
      digits: 0,
      cell: "Elevator!B13",
      origin: "ELEVATOR",
      body: "Total from all engines. With one out, half of it acts on half the distance between the engines.",
    },
    {
      label: "Distance between engines",
      unit: "m",
      value: inputs.engineOffsetM,
      digits: 3,
      cell: "H3",
      origin: "AIRFRAME",
      body: "The live engine yaws the aircraft on half of it.",
    },
  ];

  const fin: Reading[] = [
    [
      "Fin root chord",
      q(result.fin.rootChordM, "m", 3),
      "K7",
      "Chord where the fin meets the fuselage.",
    ],
    [
      "Fin lift slope",
      q(result.finLiftSlopePerRad, "1/rad", 3),
      "B4",
      "The fin's lift per radian, from its section and its aspect ratio.",
    ],
    [
      "Fin volume coefficient",
      nf(result.finVolumeCoefficient, 4),
      "B14",
      "Fin area times arm, over wing area times span. The single number that says how much fin there is.",
    ],
    [
      "Side force from the rudder",
      q(result.sideForcePerRudderRad, "1/rad", 4),
      "B16",
      "Side force coefficient per radian of rudder.",
    ],
    [
      "Yawing moment from the rudder",
      q(result.yawMomentPerRudderRad, "1/rad", 4),
      "B17",
      "Yawing moment coefficient per radian of rudder. Negative by convention.",
    ],
    [
      "Yaw stiffness",
      q(result.yawStiffnessPerRad, "1/rad", 4),
      "E16",
      "How hard the aircraft turns back into the wind, per radian of sideslip. Positive means it is directionally stable.",
    ],
    [
      "Side force from sideslip",
      q(result.sideForcePerSideslipRad, "1/rad", 4),
      "E17",
      "Side force coefficient per radian of sideslip.",
    ],
  ];

  const crosswind: Reading[] = [
    [
      "Side area",
      q(result.sideAreaM2, "m²", 2),
      "B10",
      "Fuselage plus fin, with two percent for everything else standing in the wind.",
    ],
    [
      "Center of the side area",
      q(result.sideAreaCentroidM, "m", 2),
      "E7",
      "Measured from the nose.",
    ],
    [
      "Approach speed",
      q(result.approachSpeedMps, "m/s", 1),
      "E4",
      "A tenth above the stall, the slowest this case is flown at.",
    ],
    [
      "Speed through the air",
      q(result.resultantSpeedMps, "m/s", 1),
      "E5",
      "Approach speed and crosswind added as vectors.",
    ],
    [
      "Sideslip",
      q(result.crosswindSideslipRad * DEG_PER_RAD, "°", 1),
      "E13",
      "The angle the wind arrives at. The crosswind and the approach speed set it.",
    ],
    [
      "Crab angle",
      q(result.solvedCrabRad * DEG_PER_RAD, "°", 1),
      "F26",
      "How far the nose is held off the runway heading. Side force and yawing moment both balance only at this angle.",
    ],
  ];

  const engineOut: Reading[] = [
    [
      "Speed at the failure",
      q(result.minimumControlSpeedMps, "m/s", 1),
      "H2",
      "Eight tenths of the stall speed.",
    ],
    [
      "Slowest speed it can hold",
      q(result.achievableControlSpeedKnots, "kt", 1),
      "F36",
      "The slowest speed at which full rudder still holds the aircraft straight. Lower is better.",
    ],
  ];

  const travel = inputs.maxDeflectionDeg;
  const engineRudder = Math.abs(result.engineOutRudderDeg);
  const windRudder = Math.abs(result.crosswindRudderDeg);
  const solved = Number.isFinite(result.solvedCrabRad);
  const engineSizes = !solved || engineRudder >= windRudder;
  const most = engineSizes ? engineRudder : windRudder;
  const reason = engineSizes ? "An engine failure" : "The crosswind landing";
  const holds = result.engineOutHolds && result.crosswindHolds;

  let title = `${reason} needs ${q(most, "°", 1)} of the ${q(travel, "°")} of rudder`;
  if (!holds) {
    title = `${reason} needs ${q(most, "°", 1)} of rudder and only ${q(travel, "°")} is available`;
  }
  if (!solved) title = "No crab angle holds the aircraft in this crosswind";

  let note = engineSizes
    ? `The crosswind landing needs ${q(windRudder, "°", 1)}.`
    : `An engine failure needs ${q(engineRudder, "°", 1)}.`;
  if (!holds) note = "The fin needs more area or a longer arm.";

  const crabs = result.crabSweep.map((point) => point.crabRad * DEG_PER_RAD);
  const rudders = result.crabSweep.map(
    (point) => point.rudderRad * DEG_PER_RAD
  );
  const ends = [crabs[0], crabs[crabs.length - 1]];
  const crab = result.solvedCrabRad * DEG_PER_RAD;
  const side = result.crosswindRudderDeg < 0 ? -1 : 1;

  const effectivenessGuide = (
    <ControlEffectivenessGuide
      chordRatio={inputs.chordFraction}
      onApplyChordRatio={(ratio) => sheet.setEntry("chordFraction", ratio)}
      onApplyTau={(value) => sheet.setEntry("tauEffectiveness", value)}
      tau={inputs.tauEffectiveness}
    />
  );
  const referenceGuide = <RudderReferenceGuide />;

  const entryRow = ({ field, ...spec }: Entry<EntryField>) => (
    <NumberEntry
      key={field}
      id={`ru-${field}`}
      spec={spec}
      value={inputs[field]}
      onChange={(next) => sheet.setEntry(field, next)}
    />
  );
  const surfaceRow = (spec: Entry<EntryField>) =>
    entryRow({
      ...spec,
      guide:
        spec.field === "tauEffectiveness" ? effectivenessGuide : referenceGuide,
    });
  const finRow = ({ field, ...spec }: Entry<FinField>) => (
    <NumberEntry
      key={field}
      id={`ru-${field}`}
      spec={spec}
      value={inputs[field]}
      onChange={(next) => sheet.setFin(field, next)}
    />
  );
  const sections: [key: SectionKey, title: string, rows: ReactNode][] = [
    ["surface", "Rudder", SURFACE_FIELDS.map(surfaceRow)],
    ["cases", "Crosswind", CASE_FIELDS.map(entryRow)],
    ["fin", "Fin", FIN_FIELDS.map(finRow)],
    [
      "carried",
      "From other sheets",
      <CarriedList
        key="carried"
        prefix="ru"
        specs={carried.map((spec) => ({
          ...spec,
          value: nf(spec.value, spec.digits ?? 4),
          resolved: true,
        }))}
      />,
    ],
  ];

  return (
    <SheetFrame
      title={title}
      note={note}
      results={[
        {
          label: "Rudder for an engine failure",
          value: q(engineRudder, "°", 1),
          over: !result.engineOutHolds,
          hint: {
            body: "Holds the aircraft straight with one engine out at the speed shown under Engine failure.",
            cell: "C34",
          },
        },
        {
          label: "Rudder for the crosswind",
          value: q(windRudder, "°", 1),
          over: !result.crosswindHolds,
          hint: {
            body: "Holds the crab angle on the approach. Small, because the aircraft may point off the runway heading.",
            cell: "H32",
          },
        },
        {
          label: "Rudder area",
          value: q(result.rudderAreaM2, "m²", 2),
          hint: { body: "Rudder span times its chord.", cell: "B40" },
        },
      ]}
      entries={
        <>
          {sections.map(([key, heading, rows]) => (
            <InputSection
              key={key}
              open={sheet.openSections[key]}
              title={heading}
              onToggle={(open) => sheet.toggleSection(key, open)}
            >
              {rows}
            </InputSection>
          ))}
          <ResetButton onClick={sheet.reset}>Reset entries</ResetButton>
        </>
      }
    >
      <YawDrawing inputs={inputs} result={result} />

      <div className="grid gap-6 xl:grid-cols-2">
        <Figure
          id="rudder-crab"
          title="Rudder at each crab angle"
          body="The rudder that balances the side force. It falls steeply, so a small change of crab angle is a large change of rudder. The advice is to keep within 20° in these cases, so some travel is left to steer with."
          cite="Raymer, Aircraft Design: A Conceptual Approach, p. 615."
        >
          <SheetChart
            label="Rudder deflection against crab angle, with the deflection available and the advised limit"
            x="Crab angle, °"
            y="Rudder, °"
            lines={[
              { name: "Rudder", x: crabs, y: rudders, main: true },
              {
                name: "Available",
                x: ends,
                y: [side * travel, side * travel],
                limit: true,
              },
              {
                name: `${RAYMER_RUDDER_MARGIN_DEG}° advised`,
                x: ends,
                y: [
                  side * RAYMER_RUDDER_MARGIN_DEG,
                  side * RAYMER_RUDDER_MARGIN_DEG,
                ],
                dash: "dot",
                marker: true,
              },
            ]}
            points={
              solved
                ? [
                    {
                      name: "Balanced",
                      x: crab,
                      y: result.crosswindRudderDeg,
                      main: true,
                      over: !result.crosswindHolds,
                      after: true,
                    },
                  ]
                : []
            }
          />
        </Figure>
        <Figure
          id="rudder-moment"
          title="Yawing moment left over"
          body="Side force can balance at any crab angle, but the yawing moment is zero at only one. That is the angle the aircraft is flown at."
          cite="Sadraey, Aircraft Design, equations 12.114 and 12.115."
        >
          <SheetChart
            label="Yawing moment left over against crab angle, zero where the aircraft balances"
            x="Crab angle, °"
            y="Moment, N·m"
            lines={[
              {
                name: "Moment",
                x: crabs,
                y: result.crabSweep.map((point) => point.residualNm),
                main: true,
              },
            ]}
            points={
              solved ? [{ name: "Balanced", x: crab, y: 0, main: true }] : []
            }
          />
        </Figure>
      </div>

      <FinDrawing inputs={inputs} result={result} />

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Fin and rudder effect" className="self-start">
          <Readings prefix="ru-fin" rows={fin} />
        </Panel>
        <div className="grid min-w-0 gap-6 self-start">
          <Panel title="Crosswind landing">
            <Readings prefix="ru-cw" rows={crosswind} />
          </Panel>
          <Panel title="Engine failure">
            <Readings prefix="ru-eo" rows={engineOut} />
          </Panel>
        </div>
      </div>

      <Notes idPrefix="ru" warnings={warnings} />

      <Folded title="Balance at every crab angle">
        <DataTable
          columns={CRAB_COLUMNS}
          rows={result.crabSweep.map((point) => ({
            id: String(point.crabRad),
            cells: {
              crab: nf(point.crabRad * DEG_PER_RAD, 2),
              rudder: nf(point.rudderRad * DEG_PER_RAD, 2),
              left: nf(point.residualNm, 0),
            },
          }))}
        />
      </Folded>
    </SheetFrame>
  );
}
