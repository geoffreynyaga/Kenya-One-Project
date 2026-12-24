/*
 * The aileron: where it sits on the span, how large it is, and whether the
 * aircraft banks as fast as the rules ask.
 */
import { useMemo } from "react";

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
import { ControlEffectivenessGuide } from "../ControlEffectivenessGuide";
import { aileron, aileronWarnings, correctedTimeToBankS } from "./aileronCompute";
import { EntryField, useAileronSheet } from "./useAileronSheet";
import { AileronInputs, AileronResult, span } from "./utils";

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

const BANK_COLUMNS = [
  { id: "bank", header: "Bank, °" },
  { id: "time", header: "Time, s" },
];

type AileronEntry = RowSpec & { field: EntryField };

interface CarriedValue extends HintSpec {
  value: number;
  unit?: string;
  digits?: number;
}

const SURFACE_FIELDS: AileronEntry[] = [
  {
    field: "innerSpanFraction",
    label: "Inboard end",
    unit: "of half span",
    cell: "H5",
    body: "Where the aileron starts, as a fraction of half the span. The flaps take everything inboard of it.",
    typical: "0.55 to 0.70.",
  },
  {
    field: "outerSpanFraction",
    label: "Outboard end",
    unit: "of half span",
    cell: "H6",
    body: "Where it stops. Rarely the tip: the last stretch is left clear so the surface stays effective when the tip is close to stalling.",
    typical: "0.88 to 0.95.",
  },
  {
    field: "chordFraction",
    label: "Chord",
    unit: "of wing chord",
    cell: "H8",
    body: "Aileron chord as a fraction of the wing's. The effectiveness below is read from a chart at this value.",
    typical: "0.15 to 0.25.",
  },
  {
    field: "tauEffectiveness",
    label: "Effectiveness",
    cell: "H10",
    body: "How much a degree of aileron is worth against a degree of incidence on the whole wing. It is read from a chart at the chord above.",
    typical: "0.35 to 0.50 for a chord fraction near a fifth.",
    cite: "Sadraey, Aircraft Design, figure 12.12.",
  },
  {
    field: "maxDeflectionDeg",
    label: "Largest deflection",
    unit: "°",
    cell: "H16",
    body: "How far the aileron moves. Beyond about 25° the flow separates from the surface and more travel adds nothing.",
    typical: "15 to 25°.",
  },
];

const ROLL_FIELDS: AileronEntry[] = [
  {
    field: "dragArmFraction",
    label: "Damping arm",
    unit: "of half span",
    cell: "E21",
    body: "Where the drag of the rolling wing is taken to act, as a fraction of half the span. Damping goes as its cube, so a small change matters.",
    typical: "0.35 to 0.45.",
  },
  {
    field: "rollDampingDrag",
    label: "Roll damping drag",
    cell: "E20",
    body: "Drag coefficient of the wing as it rolls. The published range is wide enough to change the roll rate by a fifth.",
    typical: "0.7 to 1.2.",
  },
  {
    field: "requiredBankDeg",
    label: "Required bank",
    unit: "°",
    cell: "H23",
    body: "The bank angle the aircraft must reach within the time below. The certification rules set it.",
    typical: "30° for light aircraft.",
    cite: "FAR Part 23.",
  },
  {
    field: "requiredTimeS",
    label: "Required time",
    unit: "s",
    cell: "H24",
    body: "How long it may take. The aileron has to bank the aircraft in less than this.",
    typical: "1.3 to 1.8 s depending on weight class.",
    cite: "FAR Part 23.",
  },
];

/** Half the wing from above, to scale, with the aileron on its trailing edge. */
function AileronDrawing({
  inputs,
  result,
}: {
  inputs: AileronInputs;
  result: AileronResult;
}) {
  const semi = inputs.wingspanM / 2;
  const { rootChordM: root, innerStationM: inner, outerStationM: outer } = result;
  if (!(semi > 0) || !(root > 0)) return null;

  const chordAt = (y: number) => root * (1 + ((inputs.taperRatio - 1) * y) / semi);
  const hingeAt = (y: number) => chordAt(y) * (1 - inputs.chordFraction);
  const room = semi * 0.065;
  const back = Math.max(root, chordAt(semi));
  const bar = (to: number, row: number) =>
    `M 0,${row} H ${to} M 0,${row - room * 0.25} v ${room * 0.5} M ${to},${row - room * 0.25} v ${room * 0.5}`;

  return (
    <Figure
      id="aileron-planform"
      title="Aileron on the wing"
      body="Half the wing from above, drawn to scale. The centerline is on the left and the leading edge is at the top."
    >
      <div className="max-w-[640px]">
        <Drawing
          label="Half the wing from above with the aileron on its trailing edge"
          box={[-room * 0.5, -room * 0.3, semi + room, back + room * 4.5]}
          labels={[
            {
              text: `Aileron ${q(result.aileronSpanM, "m", 2)} by ${q(result.aileronChordM, "m", 2)}`,
              x: (inner + outer) / 2,
              y: hingeAt((inner + outer) / 2) / 2,
            },
            {
              text: `Inboard end ${q(inner, "m", 2)}`,
              x: inner / 2,
              y: back + room * 1.6,
            },
            {
              text: `Outboard end ${q(outer, "m", 2)}`,
              x: outer / 2,
              y: back + room * 3.5,
            },
          ]}
        >
          <path
            {...LINE}
            className="fill-studio-panel text-ink-muted"
            d={`M 0,0 H ${semi} V ${chordAt(semi)} L 0,${root} Z`}
          />
          <path
            {...LINE}
            className="fill-studio-fill text-ink"
            d={`M ${inner},${hingeAt(inner)} L ${outer},${hingeAt(outer)} V ${chordAt(outer)} L ${inner},${chordAt(inner)} Z`}
            strokeLinejoin="round"
            strokeWidth="2.5"
          />
          <path
            {...LINE}
            className="text-ink-faint"
            d={`${bar(inner, back + room * 0.9)} ${bar(outer, back + room * 2.8)}`}
          />
        </Drawing>
      </div>
    </Figure>
  );
}

export default function Aileron() {
  const sheet = useAileronSheet();
  const { inputs } = sheet;

  const result = useMemo(() => aileron(inputs), [inputs]);
  const warnings = useMemo(
    () => aileronWarnings(inputs, result),
    [inputs, result]
  );

  const carried: CarriedValue[] = [
    {
      label: "Design weight",
      unit: "kg",
      value: result.massKg,
      digits: 1,
      cell: "B5",
      origin: "SHEET 01",
      body: "Maximum takeoff mass. With the span it sets the inertia the aileron has to overcome.",
    },
    {
      label: "Wing area",
      unit: "m²",
      value: inputs.wingAreaM2,
      digits: 3,
      cell: "B7",
      origin: "SHEET 02",
      body: "Reference area, in the units this sheet is written in.",
    },
    {
      label: "Wingspan",
      unit: "m",
      value: inputs.wingspanM,
      digits: 3,
      cell: "B13",
      origin: "SHEET 02",
      body: "The aileron is placed as a fraction of this, and the inertia goes as its square.",
    },
    {
      label: "Mean chord",
      unit: "m",
      value: inputs.meanChordM,
      digits: 4,
      cell: "B15",
      origin: "SHEET 02",
      body: "Span over aspect ratio. The aileron chord is a fraction of it.",
    },
    {
      label: "Root chord",
      unit: "m",
      value: result.rootChordM,
      digits: 4,
      cell: "B14",
      origin: "SHEET 06",
      body: "Chord at the centerline. The rolling moment is integrated across the taper from here.",
    },
    {
      label: "Taper ratio",
      value: inputs.taperRatio,
      digits: 3,
      cell: "B12",
      origin: "SHEET 06",
      body: "Tip chord over root chord. It decides how much an aileron near the tip is worth against one of the same area further in.",
    },
    {
      label: "Aspect ratio",
      value: inputs.aspectRatio,
      digits: 2,
      cell: "B6",
      origin: "SHEET 02",
      body: "Span squared over area.",
    },
    {
      label: "Wing lift slope",
      unit: "1/rad",
      value: inputs.wingLiftSlopePerRad,
      digits: 4,
      cell: "B11",
      origin: "SHEET 06",
      body: "Lift the wing makes per radian of incidence. The aileron works by changing it locally.",
    },
    {
      label: "Stall speed",
      unit: "kt",
      value: inputs.stallSpeedKcas,
      digits: 1,
      cell: "B10",
      origin: "SHEET 02",
      body: "The roll is checked at approach speed, which is a multiple of this.",
    },
    {
      label: "Approach speed",
      unit: "times stall",
      value: inputs.approachSpeedRatio,
      digits: 2,
      cell: "B18",
      origin: "AIRFRAME",
      body: "How much above the stall the approach is flown. The roll requirement is checked here because it is the slowest the aircraft maneuvers.",
    },
    {
      label: "Roll radius of gyration",
      unit: "of half span",
      value: inputs.rollRadiusOfGyration,
      digits: 3,
      cell: "B16",
      origin: "AIRFRAME",
      body: "Dimensionless radius of gyration in roll, from published tables. It turns the mass and span into a rolling inertia.",
      cite: "Raymer, Aircraft Design, table 16.1.",
    },
    {
      label: "Tail area",
      unit: "m²",
      value: inputs.horizontalTailAreaM2,
      digits: 3,
      cell: "B8",
      origin: "AIRFRAME",
      body: "Horizontal tail area. It adds to the area damping the roll.",
    },
    {
      label: "Fin area",
      unit: "m²",
      value: inputs.verticalTailAreaM2,
      digits: 4,
      cell: "B9",
      origin: "AIRFRAME",
      body: "Vertical tail area, likewise.",
    },
    {
      label: "Tail aspect ratio",
      value: inputs.horizontalTailAspectRatio,
      digits: 2,
      cell: "B17",
      origin: "AIRFRAME",
      body: "Sets the tail span and chords reported below, which the elevator is sized against.",
    },
    {
      label: "Tail taper",
      value: inputs.horizontalTailTaper,
      digits: 2,
      cell: "B20",
      origin: "AIRFRAME",
      body: "Tail tip chord over root chord.",
    },
  ];

  const rollState: Reading[] = [
    [
      "Rolling inertia",
      q(result.rollInertiaKgM2, "kg·m²", 0),
      "B16",
      "What the aileron has to accelerate. It goes as the span squared, so it grows faster than the wing that has to move it.",
    ],
    [
      "Approach speed",
      q(result.approachSpeedMps, "m/s", 2),
      "D18",
      "The roll requirement is checked here, because dynamic pressure is lowest and the aileron weakest.",
    ],
    [
      "Rolling moment derivative",
      nf(result.rollMomentDerivative, 5),
      "H15",
      "Rolling moment coefficient per radian of aileron, integrated across the span the surface covers.",
    ],
    [
      "Rolling moment coefficient",
      nf(result.rollMomentCoefficient, 5),
      "H18",
      "The same at full deflection.",
    ],
    [
      "Rolling moment",
      q(result.rollMomentNm, "N·m", 0),
      "B21",
      "The moment itself at approach speed.",
    ],
    [
      "Damping arm",
      q(result.dampingArmM, "m", 3),
      "E22",
      "Where the drag of the rolling wing is taken to act. It enters the roll rate cubed.",
    ],
    [
      "Steady roll rate",
      q(result.steadyRollRateRadS, "rad/s", 3),
      "E23",
      "The rate the roll would settle at if the aircraft kept rolling. It does not get there inside this maneuver.",
    ],
    [
      "Bank to reach it",
      q(result.accelerationBankRad * (180 / Math.PI), "°", 0),
      "H20",
      "How much bank the aircraft uses up accelerating to that rate. Compare it with the bank the requirement asks for.",
    ],
    [
      "Roll acceleration",
      q(result.rollAccelerationRadS2, "rad/s²", 3),
      "H21",
      "What the aircraft actually does over the maneuver, since the roll never stops accelerating within it.",
    ],
  ];

  const size: Reading[] = [
    [
      "Aileron span, one side",
      q(result.aileronSpanM, "m", 3),
      "B26",
      "The distance between the inboard and outboard ends.",
    ],
    [
      "Aileron chord",
      q(result.aileronChordM, "m", 4),
      "B27",
      "Taken as a fraction of the wing's mean chord, so it is constant along the surface.",
    ],
  ];

  const tail: Reading[] = [
    [
      "Tail span",
      q(result.tail.spanM, "m", 4),
      "L6",
      "From the tail area and its aspect ratio. The elevator is sized against it.",
    ],
    [
      "Tail mean chord",
      q(result.tail.meanChordM, "m", 4),
      "L5",
      "Tail area over tail span.",
    ],
    [
      "Tail root chord",
      q(result.tail.rootChordM, "m", 4),
      "L7",
      "Chord at the tail's centerline, from its mean chord and taper.",
    ],
  ];

  // From rest at a steady roll acceleration, bank goes as the square of time.
  const lastTimeS = result.bankCurve[result.bankCurve.length - 1].timeS;
  const sheetTimes = span(0, lastTimeS, 40);
  const bankAngles = sheetTimes.map(
    (time) => inputs.requiredBankDeg * (time / result.timeToBankS) ** 2
  );
  const required = `${nf(inputs.requiredBankDeg, 0)}°`;
  const corrected = correctedTimeToBankS(result);
  const drawnTimeS = corrected ?? result.timeToBankS;
  const bankTimes = sheetTimes.map(
    (time) => time * (drawnTimeS / result.timeToBankS)
  );

  const entryRow = ({ field, ...spec }: AileronEntry) => (
    <NumberEntry
      key={field}
      id={`al-${field}`}
      spec={
        field === "tauEffectiveness"
          ? {
              ...spec,
              guide: (
                <ControlEffectivenessGuide
                  chordRatio={inputs.chordFraction}
                  onApplyChordRatio={(ratio) =>
                    sheet.setEntry("chordFraction", ratio)
                  }
                  onApplyTau={(value) =>
                    sheet.setEntry("tauEffectiveness", value)
                  }
                  tau={inputs.tauEffectiveness}
                />
              ),
            }
          : spec
      }
      value={inputs[field]}
      onChange={(next) => sheet.setEntry(field, next)}
    />
  );

  return (
    <SheetFrame
      title={`The aircraft banks ${required} in ${q(result.timeToBankS, "s", 2)}`}
      note={
        corrected === null
          ? `The rules allow ${q(inputs.requiredTimeS, "s", 1)}.`
          : `The rules allow ${q(inputs.requiredTimeS, "s", 1)}. A known error makes this time too short. Corrected, it is ${q(corrected, "s", 2)}.`
      }
      results={[
        {
          label: `Time to ${required}`,
          value: q(result.timeToBankS, "s", 2),
          over: !result.meetsRequirement,
        },
        { label: "Allowed", value: q(inputs.requiredTimeS, "s", 1) },
        {
          label: "Aileron area",
          value: q(result.aileronAreaM2, "m²", 2),
          hint: { body: "Both ailerons together.", cell: "B28" },
        },
        {
          label: "Share of the wing",
          value: `${nf(100 * result.aileronAreaFraction, 1)}%`,
          hint: {
            body: "How much of the wing area is hinged. The flaps can take only what is left of the trailing edge.",
            cell: "B29",
          },
        },
      ]}
      entries={
        <>
          <InputSection
            open={sheet.openSections.surface}
            title="Aileron"
            onToggle={(open) => sheet.toggleSection("surface", open)}
          >
            {SURFACE_FIELDS.map(entryRow)}
          </InputSection>
          <InputSection
            open={sheet.openSections.roll}
            title="Roll requirement"
            onToggle={(open) => sheet.toggleSection("roll", open)}
          >
            {ROLL_FIELDS.map(entryRow)}
          </InputSection>
          <InputSection
            open={sheet.openSections.carried}
            title="From other sheets"
            onToggle={(open) => sheet.toggleSection("carried", open)}
          >
            <CarriedList
              prefix="al"
              specs={carried.map((spec) => ({
                ...spec,
                value: nf(spec.value, spec.digits ?? 4),
                resolved: true,
              }))}
            />
          </InputSection>
          <ResetButton onClick={sheet.reset}>Reset entries</ResetButton>
        </>
      }
    >
      <AileronDrawing inputs={inputs} result={result} />

      <Figure
        id="aileron-bank"
        title={`Time to bank ${required}`}
        body="Tilt after full aileron at approach speed. The dot must be left of the red line. This is an estimate."
      >
        <SheetChart
          label={`The aircraft banks ${required} in ${q(drawnTimeS, "s", 2)}, against ${q(inputs.requiredTimeS, "s", 1)} allowed`}
          x="Time, s"
          y="Bank, °"
          lines={[
            {
              name: corrected === null ? "Bank" : "Corrected",
              x: bankTimes,
              y: bankAngles,
              main: true,
            },
            ...(corrected === null
              ? []
              : [
                  {
                    name: `Units error, ${q(result.timeToBankS, "s", 2)}`,
                    x: sheetTimes,
                    y: bankAngles,
                    dash: "dash" as const,
                  },
                ]),
            {
              name: `Required ${required}`,
              x: [0, Math.max(...bankTimes, inputs.requiredTimeS)],
              y: [inputs.requiredBankDeg, inputs.requiredBankDeg],
              marker: true,
            },
            {
              name: `Allowed ${q(inputs.requiredTimeS, "s", 1)}`,
              x: [inputs.requiredTimeS, inputs.requiredTimeS],
              y: [0, Math.max(...bankAngles)],
              limit: true,
            },
          ]}
          points={[
            {
              name: q(drawnTimeS, "s", 2),
              x: drawnTimeS,
              y: inputs.requiredBankDeg,
              main: true,
              over: drawnTimeS > inputs.requiredTimeS,
              nameRight: drawnTimeS > inputs.requiredTimeS,
            },
          ]}
        />
      </Figure>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Aircraft in roll" className="self-start">
          <Readings prefix="al-roll" rows={rollState} />
        </Panel>
        <div className="flex flex-col gap-6">
          <Panel title="Aileron size">
            <Readings prefix="al-size" rows={size} />
          </Panel>
          <Panel
            title="Tailplane size"
            hint={{
              body: "The tailplane is worked out here because its area damps the roll. The elevator is sized against these chords.",
            }}
          >
            <Readings prefix="al-tail" rows={tail} />
          </Panel>
        </div>
      </div>

      <Notes idPrefix="al" warnings={warnings} />

      <Folded title="Bank angle table">
        <DataTable
          columns={BANK_COLUMNS}
          rows={result.bankCurve.map((point) => ({
            id: String(point.bankDeg),
            chosen: point.bankDeg === inputs.requiredBankDeg,
            cells: { bank: nf(point.bankDeg, 0), time: nf(point.timeS, 3) },
          }))}
        />
      </Folded>
    </SheetFrame>
  );
}
