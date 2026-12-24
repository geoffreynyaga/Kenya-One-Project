import { useMemo } from "react";

import { SheetChart } from "../../components/chart/SheetChart";
import { NumberEntry, ResetButton } from "../../components/sheet/EntryRow";
import type { HintSpec } from "../../components/sheet/Hint";
import { InputSection } from "../../components/sheet/InputSection";
import { Figure, Notes, Panel } from "../../components/sheet/Panel";
import { CarriedList } from "../../components/sheet/SheetEntry";
import { SheetFrame } from "../../components/sheet/SheetFrame";
import { ValueRow } from "../../components/sheet/ValueRow";
import { usePersistentState } from "../../hooks/usePersistentState";
import {
  deriveVn,
  envelopeSpeeds,
  vnEnvelope,
  VnInputs,
  vnWarnings,
} from "./vnCompute";
import { WORKBOOK_INPUTS } from "./vnFixture";

const nf = (value: number, digits = 2) => {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
};

interface EntrySpec extends HintSpec {
  field: keyof VnInputs;
  unit?: string;
  source: "entry" | "carried" | "seed";
}

const FIELDS: EntrySpec[] = [
  {
    field: "limitLoadFactor",
    label: "Limit load factor",
    cell: "C3",
    source: "entry",
    body: "The most g the structure is designed to take without permanent deformation. Component weights are sized for 1.5 times this.",
    typical: "FAR 23 requires at least 2.1 + 24000/(W + 10000).",
    cite: "FAR 23.337",
  },
  {
    field: "gearLoadFactor",
    label: "Gear load factor",
    cell: "C6",
    source: "entry",
    body: "Load factor at the gear on landing. The landing case is 1.5 times it.",
    cite: "FAR 23.473",
  },
  {
    field: "negativeClMax",
    label: "Negative CL max",
    cell: "C8",
    source: "entry",
    body: "Maximum lift the wing makes inverted. Sets the lower stall parabola and so the inverted stall speed.",
    typical: "Usually smaller in magnitude than the positive CL max.",
  },
  {
    field: "mtowLb",
    label: "Takeoff weight",
    unit: "lb",
    cell: "I32",
    source: "carried",
    origin: "SHEET 01",
    body: "Design gross weight. It sets the Least allowed on the limit load factor and divides both stall parabolas.",
  },
  {
    field: "wingAreaM2",
    label: "Wing area",
    unit: "m²",
    cell: "H80",
    source: "carried",
    origin: "SHEET 02",
    body: "Reference area. With CL max it fixes how much load factor the wing can pull at a given speed.",
  },
  {
    field: "clMax",
    label: "CL max",
    cell: "B10",
    source: "carried",
    origin: "SHEET 02",
    body: "Maximum lift coefficient clean. Sets the upper stall parabola and with it the corner speed.",
  },
  {
    field: "stallSpeedKcas",
    label: "Stall speed",
    unit: "kt",
    cell: "B11",
    source: "carried",
    origin: "SHEET 02",
    body: "One-g stall.",
  },
  {
    field: "cruiseSpeedKcas",
    label: "Cruise speed",
    unit: "kt",
    cell: "B16",
    source: "seed",
    origin: "TAKE-OFF WB",
    body: "Design cruise speed. The dive speed is 1.4 times it.",
  },
];

interface ViewState {
  inputs: VnInputs;
  openSections: { entries: boolean; carried: boolean };
}

const DEFAULT_VIEW: ViewState = {
  inputs: WORKBOOK_INPUTS,
  openSections: { entries: true, carried: false },
};

export default function VnDiagram() {
  const [view, setView] = usePersistentState<ViewState>(
    "kenya-one:vn:view",
    DEFAULT_VIEW
  );
  const { inputs, openSections } = view;

  const derived = useMemo(() => deriveVn(inputs), [inputs]);
  const points = useMemo(() => vnEnvelope(inputs, derived), [inputs, derived]);
  const warnings = useMemo(() => vnWarnings(inputs, derived), [inputs, derived]);

  const setField = (field: keyof VnInputs, next: number) =>
    setView((current) => ({
      ...current,
      inputs: { ...current.inputs, [field]: next },
    }));
  const toggle = (key: keyof ViewState["openSections"], open: boolean) =>
    setView((current) => ({
      ...current,
      openSections: { ...current.openSections, [key]: open },
    }));

  const speeds = envelopeSpeeds(inputs, derived);
  const mark = (at: number, name: string) => ({
    name,
    x: [at, at],
    y: [derived.maxNegativeLoadFactor, inputs.limitLoadFactor],
    marker: true,
  });

  type Row = { label: string; value: string; hint: Omit<HintSpec, "label"> };

  const characteristics: Row[] = [
    { label: "Stall", value: `${nf(inputs.stallSpeedKcas, 1)} kt`, hint: { cell: "B11", origin: "SHEET 02", body: "One-g stall speed clean. The envelope's first corner." } },
    { label: "Inverted stall", value: `${nf(derived.invertedStallSpeedKcas, 1)} kt`, hint: { cell: "F5", body: "Stall speed inverted, where the negative parabola reaches minus one g." } },
    { label: "Negative maneuvering", value: `${nf(derived.negativeCornerSpeedKcas, 1)} kt`, hint: { cell: "F6", body: "Where the negative parabola meets the maximum negative load factor." } },
    { label: "Maneuvering", value: `${nf(derived.cornerSpeedKcas, 1)} kt`, hint: { cell: "F3", body: "Below it the wing stalls before the structure is overloaded, which makes it the fastest speed at which full control deflection is safe.", cite: "FAR 23.335(c)" } },
    { label: "Cruise", value: `${nf(inputs.cruiseSpeedKcas, 1)} kt`, hint: { cell: "B16", body: "Design cruise speed." } },
    { label: "Dive", value: `${nf(derived.diveSpeedKcas, 1)} kt`, hint: { cell: "C9", formula: "1.4 × VC", body: "Design dive speed, the right-hand edge of the envelope." } },
  ];

  const loadFactors: Row[] = [
    { label: "Least allowed", value: nf(derived.minimumLimitLoadFactor, 3), hint: { cell: "C2", formula: "2.1 + 24000/(W + 10000)", body: "The least limit load factor the rule allows at this weight.", cite: "FAR 23.337" } },
    { label: "Limit", value: nf(inputs.limitLoadFactor, 2), hint: { cell: "C3", body: "The chosen limit load factor. Must clear the floor above." } },
    { label: "Ultimate", value: nf(derived.ultimateLoadFactor, 2), hint: { cell: "C4", formula: "1.5 × limit", body: "Component weights and the wing spar caps are sized for this." } },
    { label: "Landing", value: nf(derived.landingLoadFactor, 2), hint: { cell: "C5", formula: "1.5 × gear", body: "Sizes the main and nose gear weights." } },
    { label: "Most negative", value: nf(derived.maxNegativeLoadFactor, 2), hint: { cell: "C7", formula: "−0.4 × limit", body: "The floor of the envelope." } },
  ];

  const below = inputs.limitLoadFactor < derived.minimumLimitLoadFactor;
  return (
    <SheetFrame
      title={
        below
          ? `The limit load factor is below the ${nf(derived.minimumLimitLoadFactor)} required`
          : `The structure must carry ${nf(derived.ultimateLoadFactor)} g`
      }
      note={`That is 1.5 times the limit load factor of ${nf(
        inputs.limitLoadFactor
      )}. Full control deflection is safe up to ${nf(
        derived.cornerSpeedKcas,
        0
      )} kt.`}
      results={[
        {
          label: "Ultimate load factor",
          value: nf(derived.ultimateLoadFactor),
          over: below,
        },
        {
          label: "Landing load factor",
          value: nf(derived.landingLoadFactor),
        },
        {
          label: "Maneuvering speed",
          value: `${nf(derived.cornerSpeedKcas, 1)} kt`,
        },
      ]}
      entries={
        <>
          <InputSection
            title="Load factors and speed"
            open={openSections.entries}
            onToggle={(open) => toggle("entries", open)}
          >
            {FIELDS.filter(({ source }) => source !== "carried").map((spec) => (
              <NumberEntry
                key={spec.field}
                id={`vn-${spec.field}`}
                spec={spec}
                value={inputs[spec.field]}
                onChange={(next) => setField(spec.field, next)}
              />
            ))}
          </InputSection>
          <InputSection
            title="From other sheets"
            open={openSections.carried}
            onToggle={(open) => toggle("carried", open)}
          >
            <CarriedList
              prefix="vn"
              specs={FIELDS.filter(({ source }) => source === "carried").map(
                (spec) => ({
                  ...spec,
                  value: nf(inputs[spec.field]),
                  resolved: true,
                })
              )}
            />
          </InputSection>
          <ResetButton onClick={() => setView({ ...DEFAULT_VIEW })}>
            Reset envelope entries
          </ResetButton>
        </>
      }
    >
      <Figure
        id="vn-envelope"
        title="Load factor the aircraft can reach at each speed"
        body="Below the maneuvering speed the wing stalls before it reaches the limit load factor. Above it the structure sets the limit, so the curve is flat."
        cite="FAR 23.333"
      >
        <SheetChart
          label="Positive and negative load factor limits against airspeed."
          x="Calibrated airspeed, kt"
          y="Load factor, g"
          height={420}
          lines={[
            {
              name: "Positive limit",
              x: speeds,
              y: points.map((p) => p.upperLoadFactor),
              main: true,
            },
            {
              name: "Negative limit",
              x: speeds,
              y: points.map((p) => p.lowerLoadFactor),
            },
            mark(derived.cornerSpeedKcas, "Maneuvering"),
            mark(inputs.cruiseSpeedKcas, "Cruise"),
            mark(derived.diveSpeedKcas, "Dive"),
          ]}
        />
      </Figure>
      <div className="grid gap-6 xl:grid-cols-2">
        {[
          { title: "Speeds", rows: characteristics },
          { title: "Load factors", rows: loadFactors },
        ].map(({ title, rows }) => (
          <Panel key={title} title={title} className="self-start">
            <dl className="m-0">
              {rows.map((row) => (
                <ValueRow
                  key={row.label}
                  id={`vn-${row.label.replace(/\W+/g, "-")}`}
                  {...row}
                />
              ))}
            </dl>
          </Panel>
        ))}
      </div>
      <Notes idPrefix="vn" warnings={warnings} />
    </SheetFrame>
  );
}
