/*
 * Component weights: up to seven published methods for each component, averaged
 * into an empty weight, then a centre of gravity for each loading case.
 */
import { useMemo } from "react";
import { useAtomValue } from "jotai";

import { DataTable } from "../../components/sheet/DataTable";
import {
  EntryRow,
  NumberEntry,
  ResetButton,
} from "../../components/sheet/EntryRow";
import { Folded } from "../../components/sheet/Folded";
import type { HintSpec } from "../../components/sheet/Hint";
import { InputSection } from "../../components/sheet/InputSection";
import { Notes, Panel } from "../../components/sheet/Panel";
import { CarriedList } from "../../components/sheet/SheetEntry";
import { SheetFrame } from "../../components/sheet/SheetFrame";
import { ValueRow } from "../../components/sheet/ValueRow";
import { useLayoutEntries } from "../../components/sheet/useLayoutEntries";
import {
  aircraftTypeAtom,
  fuselageDiameterMAtom,
  fuselageLengthMAtom,
} from "../../domain/atoms";
import { M_PER_FT } from "../../domain/constants";
import { getAircraftCategoryMeta } from "../../data/aircraftTypes";
import { WEIGHTS_LAYOUT_INPUT_KEYS, isWeightsLayoutInputKey } from "../../domain/layoutInputs";
import { usePersistentState } from "../../hooks/usePersistentState";
import { useWeightsInputs } from "./useWeightsInputs";
import { BAND_SOURCE_LABEL } from "./weightsBands";
import {
  METHOD_LABELS,
  METHODS,
  weightsBreakdown,
  WeightsGeometry,
  WeightsGeometryEntry,
  weightsWarnings,
} from "./weightsCompute";
import { FALLBACK_GEOMETRY } from "./weightsSeeds";

const nf = (value: number, digits = 1) => {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
};

const pct = (value: number, digits = 1) => {
  if (!Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(digits)}%`;
};

/** The component geometry is the only thing typed on this sheet. */
interface GeometrySpec extends HintSpec {
  field: keyof WeightsGeometry;
  unit?: string;
  source: "entry" | "carried" | "derived";
}

const GEOMETRY_FIELDS: GeometrySpec[] = [
  {
    field: "sFusM2",
    source: "entry",
    label: "Wetted area",
    unit: "m²",
    cell: "S4",
    body: "The whole outer surface the boundary layer sees. Raymer's fuselage weight scales on it, and the drag sheet reads the same number.",
    cite: "Raymer §15.2",
  },
  {
    field: "lFusM",
    origin: "SHEET 07",
    source: "derived",
    label: "Fuselage length",
    unit: "m",
    cell: "S5",
    body: "Length the weight equations use: the overall fuselage length from the Wing and airfoil sheet less 0.966 m, which is the spinner and prop.",
  },
  {
    field: "deltaP",
    source: "entry",
    label: "Cabin pressure differential",
    cell: "S6",
    body: "Zero for an unpressurized cabin, which drops the pressurization term out of Raymer's fuselage weight entirely.",
  },
  {
    field: "vPressurisedFt3",
    source: "entry",
    label: "Pressurized volume",
    unit: "ft³",
    cell: "S7",
    body: "Only bites when the pressure differential is non-zero; the two are multiplied together.",
  },
  {
    field: "dFsFt",
    source: "entry",
    label: "Structural depth",
    unit: "ft",
    cell: "S8",
    body: "Depth of the fuselage structure at the main frame. Raymer's fuselage weight uses the length-to-depth ratio.",
  },
  {
    field: "wFuselageFt",
    source: "entry",
    label: "Fuselage width",
    unit: "ft",
    cell: "S9",
    body: "Maximum width. Nicolai's fuselage weight uses width plus depth, and the Wing and airfoil sheet's Douglas span efficiency reads it against the span.",
  },
  {
    field: "dFuselageFt",
    source: "derived",
    label: "Fuselage depth",
    unit: "ft",
    cell: "S10",
    body: "Maximum depth. Mirrors the structural depth above rather than being entered separately.",
  },
  {
    field: "lMainGearIn",
    source: "entry",
    label: "Main gear strut",
    unit: "in",
    cell: "S11",
    body: "Strut length from the trunnion to the axle. Raymer and Nicolai both scale the gear weight on it.",
    cite: "Raymer §15.2",
  },
  {
    field: "lNoseGearIn",
    source: "entry",
    label: "Nose gear strut",
    unit: "in",
    cell: "S12",
    body: "The same for the nose leg, which carries far less load and so scales differently.",
  },
  {
    field: "wEngineLb",
    origin: "SHEET 02",
    source: "carried",
    label: "Bare engine weight",
    unit: "lb",
    cell: "S13",
    body: "One engine, dry, before installation. Raymer multiplies it by 2.575 to cover mounts, cowling and accessories.",
  },
  {
    field: "nEngines",
    origin: "SHEET 02",
    source: "carried",
    label: "Engines",
    cell: "S14",
    body: "Number of engines. Also feeds the fuel-system weight, which scales on tanks and engines together.",
  },
  {
    field: "nTanks",
    source: "entry",
    label: "Fuel tanks",
    cell: "S15",
    body: "Separate tanks. More tanks means more plumbing and more system weight for the same fuel.",
  },
  {
    field: "leDistanceM",
    source: "entry",
    label: "Leading edge datum",
    unit: "m",
    cell: "S16",
    body: "The datum every CG on this sheet is measured from. Moving it moves every one of them.",
  },
  {
    field: "wInstrumentsLb",
    source: "derived",
    label: "Instruments",
    unit: "lb",
    cell: "S17",
    body: "Installed instruments and avionics.",
    formula: "40 + 0.008 × MTOW",
  },
  {
    field: "nIntegralTanks",
    source: "entry",
    label: "Integral tanks",
    cell: "S18",
    body: "Wet-wing tanks, which carry no separate bladder. Zero drops the integral term out of the fuel-system weight.",
  },
  {
    field: "integralTankFraction",
    source: "entry",
    label: "Integral fraction",
    cell: "S19",
    body: "Fraction of the fuel carried integrally. Multiplied by the number of integral tanks to give the term Raymer and Nicolai use.",
  },
];

interface ViewState {
  /** Only the cells a human explicitly edited. Unedited cells follow live geometry. */
  overrides: Partial<WeightsGeometryEntry>;
  openSections: string[];
}

const DEFAULT_VIEW: ViewState = {
  overrides: {},
  openSections: ["geometry"],
};

const WEIGHT_COLUMNS = [
  { id: "component", header: "Component" },
  { id: "average", header: "Average, lb" },
  { id: "band", header: "Usual range, lb" },
  { id: "fraction", header: "Of takeoff weight" },
  { id: "arm", header: "Arm, m" },
  { id: "moment", header: "Moment, lb·m" },
];

const METHOD_COLUMNS = [
  { id: "component", header: "Component" },
  ...METHODS.map((method) => ({ id: method, header: METHOD_LABELS[method] })),
];

export default function DetailedWeights() {
  const [view, setView] = usePersistentState<ViewState>(
    "kenya-one:weights:view",
    DEFAULT_VIEW
  );
  const layout = useLayoutEntries(WEIGHTS_LAYOUT_INPUT_KEYS);
  const layoutInputs = layout.inputs;
  const aircraftType = useAtomValue(aircraftTypeAtom);
  const fuselageLengthM = useAtomValue(fuselageLengthMAtom);
  const fuselageDiameterM = useAtomValue(fuselageDiameterMAtom);

  const effectiveGeometry = useMemo<WeightsGeometryEntry>(() => {
    const meta = getAircraftCategoryMeta(aircraftType);
    const useScaledFuselage =
      meta.weightFamily !== "ga" ||
      aircraftType.startsWith("SailPlane") ||
      aircraftType === "Agricultural" ||
      aircraftType === "Flying_Boat";
    const diameterFt = fuselageDiameterM / M_PER_FT;
    const estimatedWettedM2 = Math.PI * fuselageDiameterM * fuselageLengthM * 0.78;
    const next: WeightsGeometryEntry = {
      ...FALLBACK_GEOMETRY,
      ...(useScaledFuselage
        ? {
            sFusM2: estimatedWettedM2,
            wFuselageFt: diameterFt,
            dFsFt: diameterFt,
          }
        : {}),
      ...(view.overrides ?? {}),
    };
    for (const key of WEIGHTS_LAYOUT_INPUT_KEYS) {
      const confirmed = layoutInputs[key];
      if (confirmed !== undefined) {
        next[key] = confirmed;
      }
    }
    return next;
  }, [aircraftType, fuselageDiameterM, fuselageLengthM, layoutInputs, view.overrides]);

  const inputs = useWeightsInputs(effectiveGeometry);
  const { geometry } = inputs;
  const result = weightsBreakdown(inputs);
  const warnings = useMemo(() => weightsWarnings(result), [result]);

  const setGeometry = (field: keyof WeightsGeometryEntry, next: number) =>
    setView((current) => ({
      ...current,
      overrides: { ...(current.overrides ?? {}), [field]: next },
    }));

  const section = (key: string) => ({
    open: view.openSections.includes(key),
    onToggle: (open: boolean) =>
      setView((current) =>
        current.openSections.includes(key) === open
          ? current
          : {
              ...current,
              openSections: open
                ? [...current.openSections, key]
                : current.openSections.filter((entry) => entry !== key),
            }
      ),
  });

  const heavier = result.emptyWeightLb >= result.initialEmptyWeightLb;
  const difference = Math.abs(result.emptyWeightLb - result.initialEmptyWeightLb);

  return (
    <SheetFrame
      title={`Empty weight comes to ${nf(result.emptyWeightLb, 0)} lb`}
      note={`That is ${nf(difference, 0)} lb ${
        heavier ? "more" : "less"
      } than the ${nf(result.initialEmptyWeightLb, 0)} lb assumed for the takeoff weight.`}
      results={[
        {
          label: "Loaded weight",
          value: `${nf(result.grossWeightLb, 0)} lb`,
          hint: {
            body: "Empty weight from the components, plus crew, passengers, payload, fuel and oil.",
          },
        },
        {
          label: "Takeoff weight",
          value: `${nf(result.oldMtowLb, 0)} lb`,
          hint: { body: "The weight every estimate here was scaled from." },
        },
        {
          label: "Difference",
          value: `${nf(result.mtowErrorLb, 0)} lb`,
          hint: {
            body: `The difference between the two, ${pct(result.mtowError)} of the takeoff weight.`,
          },
        },
      ]}
      entries={
        <>
          <InputSection title="Component geometry" {...section("geometry")}>
            {GEOMETRY_FIELDS.filter(({ source }) => source === "entry").map(
              (spec) => {
                if (isWeightsLayoutInputKey(spec.field)) {
                  return (
                    <EntryRow
                      key={spec.field}
                      id={`weights-${spec.field}`}
                      spec={spec}
                      {...layout.entry(spec.field, geometry[spec.field])}
                    />
                  );
                }
                return (
                  <NumberEntry
                    key={spec.field}
                    id={`weights-${spec.field}`}
                    spec={spec}
                    value={geometry[spec.field]}
                    onChange={(next) =>
                      setGeometry(spec.field as keyof WeightsGeometryEntry, next)
                    }
                  />
                );
              }
            )}
          </InputSection>
          <InputSection
            title="From other sheets and formulas"
            {...section("carried")}
          >
            <CarriedList
              prefix="weights"
              specs={GEOMETRY_FIELDS.filter(
                ({ source }) => source !== "entry"
              ).map((spec) => ({
                ...spec,
                value: nf(geometry[spec.field], 3),
                resolved: true,
              }))}
            />
          </InputSection>
          <ResetButton
            onClick={() => {
              setView({ ...DEFAULT_VIEW });
              layout.reset();
            }}
          >
            Reset geometry
          </ResetButton>
        </>
      }
    >
      <Panel flush title="Weight of each component">
        <DataTable
          columns={WEIGHT_COLUMNS}
          rows={result.rows.map((row) => ({
            id: row.key,
            cells: {
              component: row.label,
              average: (
                <span className="font-semibold text-ink">
                  {nf(row.averageLb)}
                </span>
              ),
              band:
                row.lowerLimitLb === null || row.upperLimitLb === null ? (
                  <span className="text-ink-muted">None published</span>
                ) : (
                  <span
                    className={row.outsideBand ? "text-accent-dark" : ""}
                    title={
                      row.bandSource ? BAND_SOURCE_LABEL[row.bandSource] : undefined
                    }
                  >
                    {nf(row.lowerLimitLb, 0)} to {nf(row.upperLimitLb, 0)}
                  </span>
                ),
              fraction: pct(row.fractionOfMtow, 2),
              arm: nf(row.armM, 3),
              moment: nf(row.momentLbM, 0),
            },
          }))}
        />
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Load carried" className="self-start">
          <dl className="m-0">
            {result.loads.map((load) => (
              <ValueRow
                key={load.key}
                id={`load-${load.key}`}
                label={load.label}
                value={`${nf(load.weightLb, 0)} lb`}
                hint={{
                  body: `${load.label} at ${nf(load.armM, 3)} m from the leading edge datum, ${pct(load.fractionOfMtow, 2)} of the takeoff weight.`,
                  cell: `L${{ fuel: 22, oil: 23, passengers: 24, payload: 25, crew: 26 }[load.key]}`,
                }}
              />
            ))}
          </dl>
        </Panel>
        <Panel
          title="Centre of gravity"
          aside="% of mean chord"
          className="self-start"
        >
          <dl className="m-0">
            {result.cases.map((entry) => (
              <ValueRow
                key={entry.key}
                id={`cg-${entry.key}`}
                label={entry.label}
                value={pct(entry.cgFractionMac, 1)}
                hint={{
                  body: `${nf(entry.weightLb, 0)} lb, with the centre of gravity ${nf(entry.cgM, 3)} m behind the leading edge datum.`,
                  cell: `N${{ crewFuel: 29, empty: 31, noPayload: 33, mtow: 35 }[entry.key as "crewFuel"]}`,
                }}
              />
            ))}
          </dl>
        </Panel>
      </div>

      <Folded title="Estimates by method, lb">
        <DataTable
          columns={METHOD_COLUMNS}
          rows={result.rows.map((row) => ({
            id: row.key,
            cells: {
              component: row.label,
              ...Object.fromEntries(
                Object.entries(row.methods).map(([method, value]) => [
                  method,
                  value === undefined ? null : nf(value),
                ])
              ),
            },
          }))}
        />
        <p className="m-0 border-t border-studio-fill px-5 py-3 text-small text-ink-muted">
          A blank means that method gives no figure for the component. The
          average uses the methods that do.
        </p>
      </Folded>

      <Notes idPrefix="weights" warnings={warnings} />
    </SheetFrame>
  );
}
