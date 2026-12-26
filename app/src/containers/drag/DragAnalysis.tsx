/*
 * Drag: what each part of the aircraft adds to CD0 in cruise.
 */
import { useMemo } from "react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";

import { BarList, type Bar } from "../../components/sheet/BarList";
import { DataTable } from "../../components/sheet/DataTable";
import {
  EntryRow,
  NumberEntry,
  ResetButton,
} from "../../components/sheet/EntryRow";
import type { HintSpec } from "../../components/sheet/Hint";
import { InputSection } from "../../components/sheet/InputSection";
import { Notes, Panel } from "../../components/sheet/Panel";
import { CarriedList } from "../../components/sheet/SheetEntry";
import { SheetFrame } from "../../components/sheet/SheetFrame";
import {
  StageCommitBar,
  useStageCommit,
} from "../../components/sheet/StageCommit";
import { UntilDrawnTag } from "../../components/sheet/UntilDrawnTag";
import { useLayoutEntries } from "../../components/sheet/useLayoutEntries";
import {
  aircraftTypeAtom,
  cd0Atom,
  committedStagesAtom,
  cruiseSpeedKnotsAtom,
  engineCountAtom,
  fuselageDiameterMAtom,
  fuselageLengthMAtom,
  horizontalTailAreaM2Atom,
  horizontalTailAspectRatioAtom,
  horizontalTailSweepDegAtom,
  meanChordMAtom,
  selectedEngineAtom,
  sweepQuarterChordDegAtom,
  thicknessToChordAtom,
  verticalTailAreaM2Atom,
  verticalTailAspectRatioAtom,
  verticalTailSweepDegAtom,
  wingAreaM2Atom,
  wingMaxThicknessStationAtom,
} from "../../domain/atoms";
import {
  isJetCategory,
  isUnpoweredCategory,
} from "../../data/aircraftTypes";
import {
  DRAG_LAYOUT_INPUT_KEYS,
  isDragLayoutInputKey,
} from "../../domain/layoutInputs";
import { usePersistentState } from "../../hooks/usePersistentState";
import { dragBuildUp, DragInputs, dragWarnings } from "./dragCompute";
import { WORKBOOK_INPUTS } from "./dragFixture";

const nf = (value: number, digits = 4) => {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
};

const millions = (value: number) => `${nf(value / 1e6, 2)}\u00a0×\u00a010⁶`;
const counts = (value: number) => `${nf(value * 1e4, 1)}`;

type NumericDragField = Exclude<
  keyof DragInputs,
  "retractableGear" | "skipPistonCooling"
>;

interface EntrySpec extends HintSpec {
  field: NumericDragField;
  unit?: string;
}

const WETTED_FIELDS: EntrySpec[] = [
  { field: "wingWettedM2", label: "Wing wetted area", unit: "m²", cell: "H4", body: "Both wing surfaces the boundary layer sees, roughly twice the plan area. The largest single contributor to parasite drag." },
  { field: "horizontalTailWettedM2", label: "Tailplane wetted area", unit: "m²", cell: "H5", body: "Wetted area of the tailplane. Carries a 10% interference allowance the wing does not." },
  { field: "verticalTailWettedM2", label: "Fin wetted area", unit: "m²", cell: "H6", body: "Wetted area of the fin. Also carries the 10% interference allowance." },
  { field: "cockpitAreaM2", label: "Canopy frontal area", unit: "m²", cell: "H7", body: "Frontal area of the canopy, charged at a flat-plate coefficient of 0.07." },
];

const SHAPE_FIELDS: EntrySpec[] = [
  { field: "wingMaxThicknessSweepDeg", label: "Wing sweep", unit: "deg", cell: "H11", body: "Sweep of the wing's maximum-thickness line, which is what the form factor uses rather than the quarter-chord sweep." },
  { field: "horizontalTailSweepDeg", label: "Tailplane sweep", unit: "deg", cell: "H12", body: "The same line on the tailplane." },
  { field: "verticalTailSweepDeg", label: "Fin sweep", unit: "deg", cell: "H13", body: "The same line on the fin. Fins are usually swept much harder than the wing." },
  { field: "tailMaxThicknessStation", label: "Tail thickest point", cell: "L3", body: "Chordwise station of maximum thickness on both tails, as a fraction of chord." },
];

const GEAR_FIELDS: EntrySpec[] = [
  { field: "tyreWidthIn", label: "Tyre width", unit: "in", cell: "L8", body: "Tyre width. With the diameter it gives the frontal area the gear drag is built from." },
  { field: "tyreDiameterIn", label: "Tyre diameter", unit: "in", cell: "L9", body: "Tyre diameter." },
  { field: "strutHeightM", label: "Strut height", unit: "m", cell: "L5", body: "Exposed strut length in the airflow." },
  { field: "strutDiameterIn", label: "Strut diameter", unit: "in", cell: "L6", body: "Strut diameter. Struts are charged a higher coefficient than tyres because they are less streamlined." },
];

/** Read live from the sheet that owns each one. */
const CARRIED_FIELDS: EntrySpec[] = [
  { field: "wingAreaM2", label: "Wing area", unit: "m²", cell: "H80", origin: "SHEET 02", body: "Reference area every CD0 on this sheet is divided by." },
  { field: "meanChordM", label: "Mean chord", unit: "m", cell: "B7", origin: "SHEET 06", body: "Reference length for the wing Reynolds number." },
  { field: "wingThicknessToChord", label: "Wing thickness ratio", cell: "B32", origin: "SHEET 06", body: "Wing thickness ratio, which drives the lifting-surface form factor." },
  { field: "wingMaxThicknessStation", label: "Wing thickest point", cell: "B33", origin: "SHEET 06", body: "Chordwise station of maximum thickness, a property of the section the wing sheet picked." },
  { field: "cruiseSpeedKt", label: "Cruise speed", unit: "kt", cell: "B16", origin: "SHEET 02", body: "The speed every Reynolds number and the cruise Mach are taken at." },
  { field: "fuselageLengthM", label: "Fuselage length", unit: "m", cell: "B4", origin: "RAYMER 6.3", untilDrawn: "fuselageLengthM", body: "Reference length for the fuselage Reynolds number and, with the diameter, the fineness ratio." },
  { field: "fuselageDiameterM", label: "Fuselage diameter", unit: "m", cell: "B3", origin: "LAYOUT", untilDrawn: "fuselageDiameterM", body: "Maximum fuselage diameter." },
];

/** No sheet works these out, so they are typed here. */
const SEED_FIELDS: EntrySpec[] = [
  { field: "fuselageWettedM2", label: "Fuselage wetted area", unit: "m²", cell: "S4", origin: "WEIGHTS WB", body: "Fuselage wetted area." },
  { field: "horizontalTailChordM", label: "Tailplane chord", unit: "m", cell: "L5", origin: "AILERON WB", body: "Reference chord for the tailplane Reynolds number." },
  { field: "verticalTailChordM", label: "Fin chord", unit: "m", cell: "K6", origin: "RUDDER WB", body: "Reference chord for the fin Reynolds number." },
  { field: "engineWeightLb", label: "Engine weight", unit: "lb", cell: "C7", origin: "TAKE-OFF WB", body: "Installed engine weight. Both the cooling and the miscellaneous allowances scale on it." },
];

interface ViewState {
  overrides: Partial<DragInputs>;
  openSections: string[];
}

const DEFAULT_VIEW: ViewState = {
  overrides: {},
  openSections: ["wetted"],
};

const SURFACE_COLUMNS = [
  { id: "surface", header: "Surface" },
  { id: "reynolds", header: "Reynolds number" },
  { id: "friction", header: "Skin friction × 10⁴" },
  { id: "form", header: "Form factor" },
];

export default function DragAnalysis() {
  const [view, setView] = usePersistentState<ViewState>(
    "kenya-one:drag:view",
    DEFAULT_VIEW
  );
  const { withdraw } = useStageCommit("drag");
  const layout = useLayoutEntries(DRAG_LAYOUT_INPUT_KEYS, withdraw);
  const layoutInputs = layout.inputs;

  /*
   * The quantities other stages own, read live. The sheet used to hold the
   * workbook's copy of each and only claim they were carried.
   */
  const aircraftType = useAtomValue(aircraftTypeAtom);
  const wingAreaM2 = useAtomValue(wingAreaM2Atom);
  const meanChordM = useAtomValue(meanChordMAtom);
  const wingThicknessToChord = useAtomValue(thicknessToChordAtom);
  const wingMaxThicknessStation = useAtomValue(wingMaxThicknessStationAtom);
  const cruiseSpeedKt = useAtomValue(cruiseSpeedKnotsAtom);
  const fuselageLengthM = useAtomValue(fuselageLengthMAtom);
  const fuselageDiameterM = useAtomValue(fuselageDiameterMAtom);
  const horizontalTailAreaM2 = useAtomValue(horizontalTailAreaM2Atom);
  const horizontalTailAspectRatio = useAtomValue(horizontalTailAspectRatioAtom);
  const horizontalTailSweepDeg = useAtomValue(horizontalTailSweepDegAtom);
  const verticalTailAreaM2 = useAtomValue(verticalTailAreaM2Atom);
  const verticalTailAspectRatio = useAtomValue(verticalTailAspectRatioAtom);
  const verticalTailSweepDeg = useAtomValue(verticalTailSweepDegAtom);
  const wingSweepDeg = useAtomValue(sweepQuarterChordDegAtom);
  const selectedEngine = useAtomValue(selectedEngineAtom);
  const engineCount = useAtomValue(engineCountAtom);

  const jetOrUnpowered =
    isJetCategory(aircraftType) || isUnpoweredCategory(aircraftType);

  const inputs = useMemo<DragInputs>(() => {
    // Raymer 6th ed., §7.6 / Eq. (12.27): S_wet ≈ S_exp * (1.977 + 0.52 * t/c) for wings,
    // 2.0 * S for tails, and π * D * L * 0.78 for a tapered fuselage body.
    const estimatedWingWettedM2 =
      wingAreaM2 * (1.977 + 0.52 * wingThicknessToChord);
    const estimatedHtWettedM2 = 2.0 * horizontalTailAreaM2;
    const estimatedVtWettedM2 = 2.0 * verticalTailAreaM2;
    const estimatedFuselageWettedM2 =
      Math.PI * fuselageDiameterM * fuselageLengthM * 0.78;
    const estimatedHtChordM = Math.sqrt(
      horizontalTailAreaM2 / Math.max(0.5, horizontalTailAspectRatio)
    );
    const estimatedVtChordM = Math.sqrt(
      verticalTailAreaM2 / Math.max(0.5, verticalTailAspectRatio)
    );
    const estimatedEngineWeightLb =
      engineCount === 0
        ? 0
        : selectedEngine?.dryWeightLb
          ? selectedEngine.dryWeightLb * engineCount
          : WORKBOOK_INPUTS.engineWeightLb;

    return {
      ...WORKBOOK_INPUTS,
      wingWettedM2: estimatedWingWettedM2,
      horizontalTailWettedM2: estimatedHtWettedM2,
      verticalTailWettedM2: estimatedVtWettedM2,
      fuselageWettedM2: estimatedFuselageWettedM2,
      horizontalTailChordM: estimatedHtChordM,
      verticalTailChordM: estimatedVtChordM,
      wingMaxThicknessSweepDeg: wingSweepDeg,
      horizontalTailSweepDeg,
      verticalTailSweepDeg,
      engineWeightLb: estimatedEngineWeightLb,
      cockpitAreaM2: jetOrUnpowered ? 0 : WORKBOOK_INPUTS.cockpitAreaM2,
      retractableGear: jetOrUnpowered,
      skipPistonCooling: jetOrUnpowered,
      ...(view.overrides ?? {}),
      ...(layoutInputs.tyreWidthIn !== undefined
        ? { tyreWidthIn: layoutInputs.tyreWidthIn }
        : {}),
      ...(layoutInputs.tyreDiameterIn !== undefined
        ? { tyreDiameterIn: layoutInputs.tyreDiameterIn }
        : {}),
      wingAreaM2,
      meanChordM,
      wingThicknessToChord,
      wingMaxThicknessStation,
      cruiseSpeedKt,
      fuselageLengthM,
      fuselageDiameterM,
    };
  }, [
    cruiseSpeedKt,
    engineCount,
    fuselageDiameterM,
    fuselageLengthM,
    horizontalTailAreaM2,
    horizontalTailAspectRatio,
    horizontalTailSweepDeg,
    jetOrUnpowered,
    layoutInputs.tyreDiameterIn,
    layoutInputs.tyreWidthIn,
    meanChordM,
    selectedEngine,
    verticalTailAreaM2,
    verticalTailAspectRatio,
    verticalTailSweepDeg,
    view.overrides,
    wingAreaM2,
    wingMaxThicknessStation,
    wingSweepDeg,
    wingThicknessToChord,
  ]);

  const result = useMemo(() => dragBuildUp(inputs), [inputs]);

  /*
   * DESIGN_LOOPS.cd0Area. The build-up is divided by the wing area Sref
   * solved, and Sref's constraint curves are drawn with CD0 — so publishing a
   * new one means the wing was sized against a drag figure that no longer
   * holds, and Sref has to be solved again. Publishing on the confirm click
   * rather than on every render is what keeps the circle from spinning.
   */
  const [carriedCd0, publishCd0] = useAtom(cd0Atom);
  const setCommittedStages = useSetAtom(committedStagesAtom);
  const publish = () => {
    const changed = Math.abs(result.totalCd0 - carriedCd0) > 1e-9;
    publishCd0(result.totalCd0);
    if (changed) {
      setCommittedStages((current) =>
        current.sref ? { ...current, sref: false } : current
      );
    }
  };
  const warnings = useMemo(() => dragWarnings(result), [result]);

  const setField = (field: NumericDragField, next: number) => {
    withdraw();
    setView((current) => ({
      ...current,
      overrides: { ...(current.overrides ?? {}), [field]: next },
    }));
  };

  const toggle = (key: string, open: boolean) =>
    setView((current) => {
      if (current.openSections.includes(key) === open) return current;
      return {
        ...current,
        openSections: open
          ? [...current.openSections, key]
          : current.openSections.filter((entry) => entry !== key),
      };
    });

  const section = (key: string) => ({
    open: view.openSections.includes(key),
    onToggle: (open: boolean) => toggle(key, open),
  });
  const entries = (key: string, title: string, specs: EntrySpec[]) => (
    <InputSection title={title} {...section(key)}>
      {specs.map((spec) =>
        isDragLayoutInputKey(spec.field) ? (
          <EntryRow
            key={spec.field}
            id={`drag-${spec.field}`}
            spec={spec}
            {...layout.entry(spec.field, inputs[spec.field])}
          />
        ) : (
          <NumberEntry
            key={spec.field}
            id={`drag-${spec.field}`}
            spec={spec}
            value={inputs[spec.field]}
            onChange={(next) => setField(spec.field, next)}
          />
        )
      )}
    </InputSection>
  );

  const bars: Bar[] = [
    ...result.surfaces.map(({ key, label, cd0 }) => ({
      id: `drag-${key}`,
      label,
      value: cd0,
    })),
    {
      id: "drag-gear",
      label: "Landing gear",
      value: result.gearCd0,
      hint: {
        cell: "E9",
        body: "Tyre and strut frontal areas turned into a drag area, then a 1.2 factor.",
      },
    },
    {
      id: "drag-cockpit",
      label: "Canopy",
      value: result.cockpitCd0,
      hint: { cell: "E10", body: "Frontal area at a flat-plate coefficient of 0.07." },
    },
    {
      id: "drag-interference",
      label: "Interference",
      value: result.parasiteCd0 * (1 - 1 / 1.05),
      hint: {
        cell: "E11",
        body: "Five percent of every surface, the gear and the canopy together.",
      },
    },
    {
      id: "drag-cooling",
      label: "Cooling",
      value: result.coolingCd0,
      hint: {
        cell: "E12",
        body: "Scales on engine weight over cruise speed and on ambient temperature, and is counted three times.",
      },
    },
    {
      id: "drag-misc",
      label: "Everything else",
      value: result.miscCd0,
      hint: { cell: "E13", body: "A flat allowance of 2e-4 per pound of engine." },
    },
  ].map((part) => ({
    ...part,
    text: `${counts(part.value)}, ${nf((part.value / result.totalCd0) * 100, 0)}%`,
  }));
  const largest = bars.reduce((a, b) => (b.value > a.value ? b : a));

  return (
    <SheetFrame
      title={`CD0 comes to ${nf(result.totalCd0, 4)}`}
      note={`The ${largest.label.toLowerCase()} adds the most, ${nf(
        (largest.value / result.totalCd0) * 100,
        0
      )}% of the total.`}
      attention={
        <StageCommitBar onConfirm={publish} quantities={["cd0"]} stage="drag" />
      }
      results={[
        {
          label: "CD0",
          value: nf(result.totalCd0, 5),
          hint: {
            cell: "E15",
            body: "Drag coefficient at zero lift. Confirming this sheet sends it to Wing area, where the constraint curves use it.",
          },
        },
        {
          label: "Before cooling",
          value: nf(result.parasiteCd0, 5),
          hint: {
            cell: "E11",
            body: "Every surface plus gear and canopy, times 1.05 for interference.",
          },
        },
        { label: "Cruise Mach", value: nf(result.cruiseMach, 3) },
      ]}
      entries={
        <>
          {entries("wetted", "Wetted areas", WETTED_FIELDS)}
          {entries("shape", "Shape", SHAPE_FIELDS)}
          {entries("gear", "Landing gear", GEAR_FIELDS)}
          {entries("seeded", "Fuselage, tail and engine", SEED_FIELDS)}
          <InputSection title="From other sheets" {...section("carried")}>
            <CarriedList
              prefix="drag"
              specs={CARRIED_FIELDS.map((spec) => ({
                ...spec,
                value: nf(inputs[spec.field], 3),
                resolved: true,
                tag: spec.untilDrawn ? (
                  <UntilDrawnTag quantity={spec.untilDrawn} />
                ) : null,
              }))}
            />
          </InputSection>
          <ResetButton
            onClick={() => {
              withdraw();
              setView({ ...DEFAULT_VIEW });
              layout.reset();
            }}
          >
            Reset drag entries
          </ResetButton>
        </>
      }
    >
      <Panel title="What adds the drag" aside="CD0 × 10⁴ and share of the total">
        <div className="pt-2">
          <BarList bars={bars} />
        </div>
      </Panel>

      <Panel
        flush
        title="Friction and shape of each surface"
        hint={{
          body: "Each surface has a skin friction coefficient at its own Reynolds number and a form factor for its shape. Both tails carry a 10% interference allowance the wing does not.",
        }}
      >
        <DataTable
          columns={SURFACE_COLUMNS}
          rows={result.surfaces.map((surface) => ({
            id: surface.key,
            cells: {
              surface: surface.label,
              reynolds: millions(surface.reynolds),
              friction: counts(surface.skinFriction),
              form: nf(surface.formFactor, 3),
            },
          }))}
        />
      </Panel>

      <Notes idPrefix="drag" warnings={warnings} />
    </SheetFrame>
  );
}
