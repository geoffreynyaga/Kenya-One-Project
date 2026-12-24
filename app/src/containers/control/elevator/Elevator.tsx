/*
 * The elevator: sized to raise the nose at takeoff, then checked against the
 * deflection it takes to trim every speed and loading.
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
import {
  CarriedList,
  Readings,
  type Reading,
} from "../../../components/sheet/SheetEntry";
import { SheetFrame } from "../../../components/sheet/SheetFrame";
import {
  fuselageLengthMAtom,
  tailConeRootRadiusMAtom,
  tailConeTipRadiusMAtom,
  thicknessToChordAtom,
  verticalTailAreaM2Atom,
  verticalTailAspectRatioAtom,
  verticalTailSweepDegAtom,
  verticalTailTaperAtom,
} from "../../../domain/atoms";
import { AircraftSide, sideHeights, surfaceEdges } from "../AircraftSide";
import { ControlEffectivenessGuide } from "../ControlEffectivenessGuide";
import { elevator, elevatorWarnings } from "./elevatorCompute";
import {
  EntryField,
  SectionKey,
  TailField,
  useElevatorSheet,
} from "./useElevatorSheet";
import { ElevatorInputs, ElevatorResult, TrimPoint } from "./utils";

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

const TRIM_COLUMNS = [
  { id: "speed", header: "Speed, kt" },
  { id: "pressure", header: "Dynamic pressure, Pa" },
  { id: "cl", header: "Lift coefficient" },
  { id: "aft", header: "Aft, sea level, °" },
  { id: "forward", header: "Forward, sea level, °" },
  { id: "aftCruise", header: "Aft, cruise altitude, °" },
  { id: "forwardCruise", header: "Forward, cruise altitude, °" },
];

type Entry<Field> = RowSpec & { field: Field };

interface CarriedValue extends HintSpec {
  value: number;
  unit?: string;
  digits?: number;
}

/** Shared values nobody else owns yet. The aileron reads them for its roll damping. */
const TAIL_FIELDS: Entry<TailField>[] = [
  {
    field: "horizontalTailAreaM2",
    label: "Tailplane area",
    unit: "m²",
    cell: "Aileron!B8",
    body: "Horizontal tail area. The elevator is a fraction of it, and with the aspect ratio it sets the span and chords the drawing is built from.",
  },
  {
    field: "horizontalTailAspectRatio",
    label: "Tailplane aspect ratio",
    cell: "Aileron!B17",
    body: "Sets the tail's own lift-curve slope and, with the area, its span.",
    typical: "3 to 5.",
  },
  {
    field: "horizontalTailTaper",
    label: "Tailplane taper",
    cell: "Aileron!B20",
    body: "Tail tip chord over root chord. It shapes the drawing. The elevator sizing does not use it, but the aileron and the weight estimate do.",
    typical: "0.7 to 1.0.",
  },
];

const SURFACE_FIELDS: Entry<EntryField>[] = [
  {
    field: "maxDeflectionDeg",
    label: "Largest deflection",
    unit: "°",
    cell: "B1",
    body: "How far the elevator moves with its trailing edge up, which raises the nose. Up is negative by convention.",
    typical: "−20 to −25°.",
  },
  {
    field: "chordFraction",
    label: "Chord",
    unit: "of tail chord",
    cell: "B29",
    body: "Elevator chord as a fraction of the tailplane's. Choose it from the effectiveness that rotation needs. The guide shows the chord that gives it.",
    typical: "0.30 to 0.45.",
  },
  {
    field: "spanFraction",
    label: "Span",
    unit: "of tail span",
    cell: "B40",
    body: "How much of the tail span the elevator covers. One means the whole tail hinges, which is usual when there is no trim tab.",
    typical: "0.9 to 1.0.",
  },
];

const ROTATION_FIELDS: Entry<EntryField>[] = [
  {
    field: "thrustN",
    label: "Thrust at rotation",
    unit: "N",
    cell: "B13",
    body: "Total thrust from all engines as the nose comes up. It acts above the wheels, so it pitches the aircraft as well as accelerating it.",
  },
  {
    field: "pitchAccelerationDegS2",
    label: "Pitch acceleration",
    unit: "°/s²",
    cell: "E12",
    body: "How fast the nose starts to rise. The tail has to supply this on top of balancing everything else.",
    typical: "8 to 12°/s² for a light aircraft.",
  },
];

const GEOMETRY_FIELDS: Entry<EntryField>[] = [
  {
    field: "mainGearXM",
    label: "Main wheels position",
    unit: "m",
    cell: "B17",
    body: "The point the other positions are measured from. The aircraft rotates about it, so the moments are taken here.",
  },
  {
    field: "cgXM",
    label: "Center of gravity position",
    unit: "m",
    cell: "B18",
    body: "Ahead of the wheels, so it is negative. The elevator has to lift this weight about the wheels.",
  },
  {
    field: "wingAcXM",
    label: "Wing aerodynamic center position",
    unit: "m",
    cell: "B21",
    body: "Where the wing and fuselage lift acts, measured from the wheels.",
  },
  {
    field: "cgZM",
    label: "Center of gravity height",
    unit: "m",
    cell: "B22",
    body: "Height of the center of gravity above the wheels. With the acceleration it makes an inertial pitching moment.",
  },
  {
    field: "dragZM",
    label: "Drag height",
    unit: "m",
    cell: "B19",
    body: "Height the airframe drag acts at.",
  },
  {
    field: "thrustZM",
    label: "Thrust height",
    unit: "m",
    cell: "B23",
    body: "Height the thrust acts at. Above the wheels it pitches the nose down as power comes on.",
  },
  {
    field: "mainGearZM",
    label: "Main wheels height",
    unit: "m",
    cell: "B20",
    body: "Zero, because the other heights are measured from it.",
  },
  {
    field: "cgArmM",
    label: "Center of gravity from leading edge",
    unit: "m",
    cell: "H16",
    body: "How far back the center of gravity sits along the chord. With the aerodynamic center below it, it sets the static stability.",
  },
  {
    field: "acArmM",
    label: "Aerodynamic center from leading edge",
    unit: "m",
    cell: "H17",
    body: "The same for the aerodynamic center. The distance between the two is the stability margin.",
  },
  {
    field: "forwardTailArmM",
    label: "Tail arm, forward loading",
    unit: "m",
    cell: "P38",
    body: "The tail arm when the aircraft is loaded as far forward as it may be. Longer, since the center of gravity has moved away from the tail.",
  },
  {
    field: "forwardCgToAcM",
    label: "Stability margin, forward loading",
    unit: "m",
    cell: "T38",
    body: "Distance from the center of gravity to the aerodynamic center at the forward limit. Larger, which is why the forward loading needs more elevator to trim.",
  },
];

/**
 * The tailplane from above, to scale. The tail chord on this sheet is the mean
 * geometric chord, so the root chord follows from it and the taper.
 */
function TailplaneDrawing({
  inputs,
  result,
}: {
  inputs: ElevatorInputs;
  result: ElevatorResult;
}) {
  const semi = result.tailSpanM / 2;
  const root = (2 * result.tailChordM) / (1 + inputs.horizontalTailTaper);
  const tip = root * inputs.horizontalTailTaper;
  if (!(semi > 0) || !(root > 0)) return null;

  const chordAt = (y: number) => root + ((tip - root) * Math.abs(y)) / semi;
  const hingeAt = (y: number) => chordAt(y) - result.elevatorChordM;
  const end = result.elevatorSpanM / 2;
  const room = semi * 0.13;
  const back = Math.max(root, tip);

  return (
    <Figure
      id="elevator-planform"
      title="Tailplane and elevator"
      body="The tailplane from above, drawn to scale with its leading edge at the top. The elevator is the strip along the trailing edge."
    >
      <div className="max-w-[640px]">
        <Drawing
          label="Tailplane from above with the elevator on its trailing edge"
          box={[-semi - room * 0.3, -room * 0.2, (semi + room * 0.3) * 2, back + room * 1.2]}
          labels={[
            {
              text: `Tailplane ${q(result.tailSpanM, "m", 2)} by ${q(result.tailChordM, "m", 2)}`,
              x: 0,
              y: hingeAt(0) / 2,
            },
            {
              text: `Elevator ${q(result.elevatorSpanM, "m", 2)} by ${q(result.elevatorChordM, "m", 2)}`,
              x: 0,
              y: back + room * 0.5,
            },
          ]}
        >
          <path
            {...LINE}
            className="fill-studio-panel text-ink-muted"
            d={`M ${-semi},0 H ${semi} V ${tip} L 0,${root} L ${-semi},${tip} Z`}
          />
          <path
            {...LINE}
            className="fill-studio-fill text-ink"
            d={`M ${-end},${hingeAt(end)} L 0,${hingeAt(0)} L ${end},${hingeAt(end)} V ${chordAt(end)} L 0,${root} L ${-end},${chordAt(end)} Z`}
            strokeLinejoin="round"
            strokeWidth="2.5"
          />
        </Drawing>
      </div>
    </Figure>
  );
}

/** The forces on the aircraft about the main wheels, at the positions entered. */
function RotationDrawing({
  inputs,
  result,
}: {
  inputs: ElevatorInputs;
  result: ElevatorResult;
}) {
  const fuselageLength = useAtomValue(fuselageLengthMAtom);
  const rootRadius = useAtomValue(tailConeRootRadiusMAtom);
  const tipRadius = useAtomValue(tailConeTipRadiusMAtom);
  const wingThicknessRatio = useAtomValue(thicknessToChordAtom);
  const finArea = useAtomValue(verticalTailAreaM2Atom);
  const finAspect = useAtomValue(verticalTailAspectRatioAtom);
  const finTaper = useAtomValue(verticalTailTaperAtom);
  const finSweepDeg = useAtomValue(verticalTailSweepDegAtom);

  const { cgXM, mainGearXM, wingAcXM, tailAcXM, cgZM, mainGearZM } = inputs;
  const arm = tailAcXM - wingAcXM;
  if (!(arm > 0) || !(tailAcXM > cgXM) || !(finArea > 0)) return null;

  const span = Math.sqrt(finArea * finAspect);
  const fin = {
    span,
    chord: finArea / span,
    taper: finTaper,
    sweepDeg: finSweepDeg,
  };
  // The tail closes the fuselage, so the length left over is ahead of the wing.
  const end = Math.max(
    surfaceEdges(fin, span, arm)(0)[1],
    arm + result.tailChordM * 0.75
  );
  const nose = Math.max(
    fuselageLength - end,
    inputs.meanChordM / 4 + rootRadius * 2
  );
  const heights = sideHeights(rootRadius, tipRadius);

  const length = nose + end;
  const force = length * 0.1;
  const head = length * 0.013;
  const room = length * 0.05;
  const front = wingAcXM - nose;
  const back = wingAcXM + end;
  const ground = -mainGearZM;
  const row = ground + room * 2.2;
  const wheel = cgZM * 0.16;
  const roof = -cgZM - rootRadius - force;
  const top = Math.max(-roof + room * 1.4, cgZM - heights.finRoot + span + room * 0.4);
  const left = front - force - room * 1.2;
  const right = back + force + room * 1.2;
  const tailY = -cgZM + heights.tail;
  // The tail load is negative when the tail pushes down.
  const tailWay = result.tailLoadN < 0 ? 1 : -1;
  const tailTip = tailY + tailWay * (force + tipRadius);

  const upright = (x: number, from: number, to: number) => {
    const way = Math.sign(to - from);
    return `M ${x},${from} V ${to} m ${-head},${-way * head * 1.6} l ${head},${way * head * 1.6} l ${head},${-way * head * 1.6}`;
  };
  const level = (from: number, y: number, way: 1 | -1) =>
    `M ${from},${y} h ${way * force} m ${-way * head * 1.6},${-head} l ${way * head * 1.6},${head} l ${-way * head * 1.6},${head}`;

  return (
    <Figure
      id="elevator-forces"
      title="Forces as the nose comes up"
      body="The arrows start at the positions entered, seen from the side. They show directions, not sizes. Thrust and drag are drawn ahead of and behind the aircraft, at the heights they act at. The fuselage, the fin and the wheels are only there to show where the forces are, and the centerline is drawn at the height of the center of gravity."
    >
      <div className="max-w-[860px]">
        <Drawing
          label="Aircraft from the side with weight, thrust, drag, wing lift and tail load acting about the main wheels"
          box={[left, -top, right - left, top + row + room * 1.4]}
          labels={[
            {
              text: "Weight",
              x: cgXM - head * 1.5,
              y: ground - (cgZM - rootRadius) * 0.45,
              anchor: "end",
            },
            { text: "Wing lift", x: wingAcXM, y: roof - room * 0.6 },
            {
              text: "Thrust",
              x: front - room * 0.6 - force / 2,
              y: -inputs.thrustZM + room * 0.7,
            },
            {
              text: "Drag",
              x: back + room * 0.6 + force / 2,
              y: -inputs.dragZM + room * 0.7,
            },
            {
              text: `Tail load ${q(Math.abs(result.tailLoadN), "N", 0)}`,
              x: tailAcXM,
              y: tailTip + tailWay * room * 0.6,
            },
            {
              text: `Center of gravity to tail ${q(tailAcXM - cgXM, "m", 2)}`,
              x: (cgXM + tailAcXM) / 2,
              y: row + room * 0.7,
            },
          ]}
        >
          <path
            {...LINE}
            className="text-ink-muted"
            d={`M ${mainGearXM},${ground - wheel} L ${mainGearXM - wheel * 0.4},${-cgZM + rootRadius * 0.9} M ${front + nose * 0.3},${ground - wheel} V ${-cgZM + rootRadius * 0.9}`}
            strokeWidth="2"
          />
          <g transform={`translate(${wingAcXM} ${-cgZM})`}>
            <AircraftSide
              arm={arm}
              end={end}
              fin={fin}
              nose={nose}
              rootRadius={rootRadius}
              tailplaneChord={result.tailChordM}
              tipRadius={tipRadius}
              wingChord={inputs.meanChordM}
              wingThicknessRatio={wingThicknessRatio}
            />
          </g>
          <circle
            className="fill-ink"
            cx={mainGearXM}
            cy={ground - wheel}
            r={wheel}
          />
          <circle
            className="fill-ink-muted"
            cx={front + nose * 0.3}
            cy={ground - wheel * 0.8}
            r={wheel * 0.8}
          />
          <path
            {...LINE}
            className="text-ink-faint"
            d={`M ${left},${ground} H ${right} M ${cgXM},${row} H ${tailAcXM} M ${cgXM},${row - head} v ${head * 2} M ${tailAcXM},${row - head} v ${head * 2}`}
          />
          <circle className="fill-ink" cx={cgXM} cy={-cgZM} r={head * 0.9} />
          <path
            {...LINE}
            className="text-ink"
            d={[
              upright(cgXM, -cgZM, ground - head),
              upright(wingAcXM, -cgZM + heights.wing, roof),
              level(back + room * 0.6, -inputs.dragZM, 1),
              level(front - room * 0.6, -inputs.thrustZM, -1),
              upright(tailAcXM, tailY, tailTip),
            ].join(" ")}
            strokeWidth="2"
          />
        </Drawing>
      </div>
    </Figure>
  );
}

export default function Elevator() {
  const sheet = useElevatorSheet();
  const { inputs } = sheet;

  const result = useMemo(() => elevator(inputs), [inputs]);
  const warnings = useMemo(
    () => elevatorWarnings(inputs, result),
    [inputs, result]
  );

  const carried: CarriedValue[] = [
    {
      label: "Tail aerodynamic center position",
      unit: "m",
      value: inputs.tailAcXM,
      digits: 3,
      cell: "B24",
      origin: "CONTROL 01",
      body: "Where the tail load acts, measured from the wheels: the wing position plus the arm chosen on Tail arm. The elevator works on this lever.",
    },
    {
      label: "Design weight",
      unit: "kg",
      value: result.massKg,
      digits: 1,
      cell: "Aileron!B5",
      origin: "SHEET 01",
      body: "Maximum takeoff mass. It sets both the weight taking a lever about the wheels and the inertia the nose has to be swung through.",
    },
    {
      label: "Wing area",
      unit: "m²",
      value: inputs.wingAreaM2,
      digits: 3,
      cell: "Aileron!B7",
      origin: "SHEET 02",
      body: "Reference area.",
    },
    {
      label: "Mean chord",
      unit: "m",
      value: inputs.meanChordM,
      digits: 4,
      cell: "Aileron!B15",
      origin: "SHEET 02",
      body: "The length every pitching moment is made dimensionless on.",
    },
    {
      label: "Rotation speed",
      unit: "m/s",
      value: inputs.rotationSpeedMps,
      digits: 3,
      cell: "B10",
      origin: "SHEET 02",
      body: "The nose comes up at the stall speed. It is the slowest the tail ever has to work, which is what makes rotation the sizing case.",
    },
    {
      label: "Wing lift slope",
      unit: "1/rad",
      value: inputs.wingLiftSlopePerRad,
      digits: 4,
      cell: "Aileron!B11",
      origin: "SHEET 06",
      body: "Lift per radian of wing incidence. It appears in the trim solution and in the downwash the tail sees.",
    },
    {
      label: "Lift coefficient at zero incidence",
      value: inputs.liftAtZeroIncidence,
      digits: 4,
      cell: "B7",
      origin: "SHEET 06",
      body: "The lift a cambered wing makes with its chord level. The tail trims against it at every speed.",
    },
    {
      label: "Wing and body moment coefficient",
      value: inputs.wingMomentCoefficient,
      digits: 5,
      cell: "E3",
      origin: "SHEET 06",
      body: "The wing's own nose-down pitching moment, scaled from the section's onto the wing's lift slope.",
    },
    {
      label: "Wing incidence",
      unit: "°",
      value: inputs.wingIncidenceDeg,
      digits: 2,
      cell: "E4",
      origin: "SHEET 06",
      body: "How the wing is rigged relative to the fuselage. It sets the downwash the tail flies in.",
    },
    {
      label: "Drag coefficient, gear and flap down",
      value: inputs.takeoffDragCoefficient,
      digits: 5,
      cell: "B5",
      origin: "SHEET 02",
      body: "Parasite drag on the ground roll, wheels down and takeoff flap out.",
    },
    {
      label: "Lift coefficient, ground roll",
      value: inputs.takeoffLiftCoefficient,
      digits: 4,
      cell: "E7",
      origin: "TAKE-OFF",
      body: "Lift the wing makes in the ground attitude. It takes weight off the wheels before the nose ever moves.",
    },
    {
      label: "Ground-run coefficient",
      value: inputs.groundRunCoefficient,
      digits: 5,
      cell: "B11",
      origin: "SHEET 02",
      body: "The drag coefficient less the rolling friction times the lift coefficient. It comes from the ground-run equation and is used here as if it were a friction coefficient.",
    },
    {
      label: "Rolling friction",
      value: inputs.rollingFriction,
      digits: 3,
      cell: "Sref!B30",
      origin: "SHEET 02",
      body: "What the tires actually resist with, for comparison with the line above.",
    },
    {
      label: "Tail section lift slope",
      unit: "1/°",
      value: inputs.tailSectionLiftSlopePerDeg,
      digits: 4,
      cell: "H2",
      origin: "AIRFRAME",
      body: "Section lift slope of the tailplane, usually a symmetric section.",
    },
    {
      label: "Tail incidence",
      unit: "°",
      value: inputs.tailIncidenceDeg,
      digits: 4,
      cell: "H4",
      origin: "AIRFRAME",
      body: "How the tailplane is rigged. Slightly negative, so it carries a download in the cruise.",
    },
    {
      label: "Tail efficiency",
      value: inputs.tailEfficiency,
      digits: 3,
      cell: "H6",
      origin: "AIRFRAME",
      body: "How much of the free-stream dynamic pressure reaches the tail, after the wing and body have taken their share.",
    },
    {
      label: "Stall angle",
      unit: "°",
      value: inputs.wingStallAngleDeg,
      digits: 1,
      cell: "E6",
      origin: "SHEET 06",
      body: "The wing's stalling angle. Rotation is taken two degrees short of it, and the tail's own stall is checked against the same figure.",
    },
    {
      label: "Cruise speed",
      unit: "kt",
      value: inputs.cruiseSpeedKtas,
      digits: 1,
      cell: "B6",
      origin: "SHEET 02",
      body: "Where the trim is quoted.",
    },
    {
      label: "Cruise altitude",
      unit: "ft",
      value: inputs.cruiseAltitudeFt,
      digits: 0,
      cell: "cruise!B6",
      origin: "SHEET 02",
      body: "The second trim curve is flown here, where thinner air needs more elevator at the same speed.",
    },
  ];

  const moments: Reading[] = [
    [
      "Pitching inertia",
      q(result.pitchInertiaKgM2, "kg·m²", 0),
      "B2",
      "What the nose has to be swung through. It turns the pitch rate asked for into a moment the tail must supply on top of the balance.",
    ],
    [
      "Drag at rotation",
      q(result.dragAtRotationN, "N", 0),
      "H11",
      "Airframe drag with the gear and flap out, at the speed the nose comes up.",
    ],
    [
      "Wing lift at rotation",
      q(result.liftAtRotationN, "N", 0),
      "H12",
      "The wing is already carrying most of the weight before the nose moves, which is why the friction is small.",
    ],
    [
      "Ground friction",
      q(result.frictionN, "N", 0),
      "B14",
      "What the tires hold back with, on the weight still on the wheels.",
    ],
    [
      "Acceleration",
      q(result.accelerationMps2, "m/s²", 3),
      "B15",
      "What is left of the thrust. It makes an inertial pitching moment through the height of the center of gravity.",
    ],
    [
      "Wing and body moment",
      q(result.moments.aerodynamicNm, "N·m", 0),
      "E15",
      "The wing's own nose-down moment. Negative, and the tail has to carry it.",
    ],
    [
      "Weight moment",
      q(result.moments.weightNm, "N·m", 0),
      "E16",
      "Weight acting ahead of the wheels holds the nose down. It is the largest single term here.",
    ],
    [
      "Drag moment",
      q(result.moments.dragNm, "N·m", 0),
      "E17",
      "Drag acting above the wheels pitches the nose up, which helps.",
    ],
    [
      "Thrust moment",
      q(result.moments.thrustNm, "N·m", 0),
      "E18",
      "Thrust above the wheels pitches the nose down, which does not.",
    ],
    [
      "Wing lift moment",
      q(result.moments.liftNm, "N·m", 0),
      "E19",
      "Lift acting behind the wheels helps lift the nose.",
    ],
    [
      "Inertial moment",
      q(result.moments.accelerationNm, "N·m", 0),
      "E20",
      "The aircraft accelerating forward with its mass above the wheels.",
    ],
    [
      "Tail lift coefficient",
      nf(result.tailLiftCoefficient, 4),
      "E23",
      "The tail load as a lift coefficient. The elevator has to produce it.",
    ],
  ];

  const surface: Reading[] = [
    [
      "Tail lift slope",
      q(result.tailLiftSlopePerRad, "1/rad", 4),
      "H3",
      "The tailplane's own lift-curve slope, lifted from its section by its aspect ratio.",
    ],
    [
      "Downwash at zero lift",
      q(result.downwashAtZeroLiftRad * (180 / Math.PI), "°", 3),
      "H22",
      "How far the wing has already turned the air down before the tail sees it.",
    ],
    [
      "Downwash slope",
      nf(result.downwashSlope, 4),
      "H24",
      "How much of every degree the wing pitches through the tail loses to downwash.",
    ],
    [
      "Tail angle of attack",
      q(result.tailAngleOfAttackDeg, "°", 3),
      "B26",
      "What the tailplane actually flies at, once rigging and downwash are accounted for.",
    ],
    [
      "Effectiveness required",
      nf(result.requiredEffectiveness, 4),
      "B27",
      "How much of a whole-tail incidence change the elevator must be worth to make the load rotation demands. Read the elevator chord from a chart at this value.",
    ],
    [
      "Zero-lift shift",
      q(result.zeroLiftShiftDeg, "°", 3),
      "B30",
      "How far full deflection moves the tail's zero-lift angle.",
    ],
    [
      "Tail volume coefficient",
      nf(result.tailVolumeCoefficient, 4),
      "B31",
      "Tail area times arm, over wing area times chord. The single number that says how much tail there is.",
    ],
    [
      "Pitch stability",
      q(result.momentSlopePerRad, "1/rad", 4),
      "G29",
      "How the pitching moment changes with incidence. Negative means the aircraft is statically stable — it pitches back down when disturbed up.",
    ],
    [
      "Elevator control power",
      q(result.momentPerElevatorRad, "1/rad", 4),
      "B32",
      "Pitching moment per radian of elevator. ",
    ],
    [
      "Lift from the elevator",
      q(result.liftPerElevatorRad, "1/rad", 4),
      "B33",
      "Lift per radian of elevator, on the whole aircraft.",
    ],
    [
      "Elevator span",
      q(result.elevatorSpanM, "m", 4),
      "B41",
      "A fraction of the tail span.",
    ],
    [
      "Elevator chord",
      q(result.elevatorChordM, "m", 4),
      "E41",
      "A fraction of the tail chord.",
    ],
  ];

  const tailCheck: Reading[] = [
    [
      "Angle of attack at rotation",
      q(result.rotationAngleOfAttackDeg, "°", 1),
      "J29",
      "The nose is brought up to two degrees short of the wing's stall.",
    ],
    [
      "Angle the tail sees",
      q(result.tailAngleAtRotationDeg, "°", 3),
      "J30",
      "Much less, because the wing turns the air down before it gets there.",
    ],
    [
      "Angle the tail stalls at",
      q(result.tailStallMarginDeg, "°", 1),
      "J31",
      "The section's stalling angle less the allowance for the body ahead of it.",
    ],
  ];

  const available = Math.abs(inputs.maxDeflectionDeg);
  const worstTrim = [...result.trimSeaLevel, ...result.trimCruise].reduce(
    (most, point) =>
      Math.max(most, Math.abs(point.aftDeg), Math.abs(point.forwardDeg)),
    0
  );
  const speeds = result.trimSeaLevel.map((point) => point.speedKtas);

  const effectivenessGuide = (
    <ControlEffectivenessGuide
      chordRatio={inputs.chordFraction}
      onApplyChordRatio={(ratio) => sheet.setEntry("chordFraction", ratio)}
      requiredTau={result.requiredEffectiveness}
      tau={result.requiredEffectiveness}
    />
  );
  const entryRow = ({ field, ...spec }: Entry<EntryField>) => (
    <NumberEntry
      key={field}
      id={`el-${field}`}
      spec={
        field === "chordFraction"
          ? { ...spec, guide: effectivenessGuide }
          : spec
      }
      value={inputs[field]}
      onChange={(next) => sheet.setEntry(field, next)}
    />
  );
  const tailRow = ({ field, ...spec }: Entry<TailField>) => (
    <NumberEntry
      key={field}
      id={`el-${field}`}
      spec={spec}
      value={inputs[field]}
      onChange={(next) => sheet.setTail(field, next)}
    />
  );
  const sections: [key: SectionKey, title: string, rows: ReactNode][] = [
    ["surface", "Elevator", SURFACE_FIELDS.map(entryRow)],
    ["tail", "Tailplane", TAIL_FIELDS.map(tailRow)],
    ["rotation", "Rotation", ROTATION_FIELDS.map(entryRow)],
    ["geometry", "Positions", GEOMETRY_FIELDS.map(entryRow)],
    [
      "carried",
      "From other sheets",
      <CarriedList
        key="carried"
        prefix="el"
        specs={carried.map((spec) => ({
          ...spec,
          value: nf(spec.value, spec.digits ?? 4),
          resolved: true,
        }))}
      />,
    ],
  ];

  const trimChart = (where: string, points: TrimPoint[]) => (
    <SheetChart
      label={`Elevator deflection to trim against airspeed ${where}, for the aft and forward loadings, with the deflection available`}
      x="Airspeed, kt"
      y="Elevator, °"
      lines={[
        {
          name: "Forward loading",
          x: speeds,
          y: points.map((point) => point.forwardDeg),
          main: true,
        },
        {
          name: "Aft loading",
          x: speeds,
          y: points.map((point) => point.aftDeg),
        },
        {
          name: "Available",
          x: [speeds[0], speeds[speeds.length - 1]],
          y: [inputs.maxDeflectionDeg, inputs.maxDeflectionDeg],
          limit: true,
        },
      ]}
    />
  );

  return (
    <SheetFrame
      title={
        worstTrim > available
          ? `Trim needs ${q(worstTrim, "°", 1)} of elevator and only ${q(available, "°")} is available`
          : `The elevator trims every speed within ${q(worstTrim, "°", 1)}`
      }
      note={
        worstTrim > available
          ? "This is at the slowest speed. The tail needs more area, a longer arm or more elevator chord."
          : `It can move ${q(available, "°")}.`
      }
      results={[
        {
          label: "Elevator area",
          value: q(result.elevatorAreaM2, "m²", 2),
          hint: { body: "Elevator span times its chord.", cell: "B43" },
        },
        {
          label: "Tail load to rotate",
          value: q(result.tailLoadN, "N"),
          hint: {
            body: "What the tail has to supply to balance every other moment about the wheels and pitch at the rate asked for. Negative means it pushes down.",
            cell: "E22",
          },
        },
        {
          label: "Largest trim",
          value: q(worstTrim, "°", 1),
          over: worstTrim > available,
        },
      ]}
      entries={
        <>
          {sections.map(([key, title, rows]) => (
            <InputSection
              key={key}
              open={sheet.openSections[key]}
              title={title}
              onToggle={(open) => sheet.toggleSection(key, open)}
            >
              {rows}
            </InputSection>
          ))}
          <ResetButton onClick={sheet.reset}>Reset entries</ResetButton>
        </>
      }
    >
      <div className="grid gap-6 xl:grid-cols-2">
        <Figure
          id="elevator-trim-sea"
          title="Trim at sea level"
          body="At low speed the wing needs a high angle and the tail a large download, so the elevator moves furthest. The forward loading needs more than the aft one, and that sets the forward limit."
        >
          {trimChart("at sea level", result.trimSeaLevel)}
        </Figure>
        <Figure
          id="elevator-trim-cruise"
          title="Trim at cruise altitude"
          body="The speeds are true airspeeds. The air is thinner here, so the same speed needs more elevator."
        >
          {trimChart("at cruise altitude", result.trimCruise)}
        </Figure>
      </div>

      <TailplaneDrawing inputs={inputs} result={result} />
      <RotationDrawing inputs={inputs} result={result} />

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Moments about the wheels" className="self-start">
          <Readings prefix="el-rot" rows={moments} />
        </Panel>
        <Panel title="Elevator and tail" className="self-start">
          <Readings prefix="el-sur" rows={surface} />
        </Panel>
      </div>

      <Panel title="Tail stall at rotation">
        <p className={`m-0 mb-2 ${result.tailFlies ? "" : "text-accent-dark"}`}>
          {result.tailFlies
            ? "The tail is well short of its stall when the nose comes up."
            : "The tail reaches its stall angle as the nose comes up, so the aircraft may not rotate."}
        </p>
        <Readings prefix="el-chk" rows={tailCheck} />
      </Panel>

      <Notes idPrefix="el" warnings={warnings} />

      <Folded title="Trim at every speed">
        <DataTable
          columns={TRIM_COLUMNS}
          rows={result.trimSeaLevel.map((point, index) => ({
            id: String(point.speedKtas),
            cells: {
              speed: nf(point.speedKtas, 0),
              pressure: nf(point.dynamicPressurePa, 0),
              cl: nf(point.cl, 3),
              aft: nf(point.aftDeg, 2),
              forward: nf(point.forwardDeg, 2),
              aftCruise: nf(result.trimCruise[index].aftDeg, 2),
              forwardCruise: nf(result.trimCruise[index].forwardDeg, 2),
            },
          }))}
        />
      </Folded>
    </SheetFrame>
  );
}
