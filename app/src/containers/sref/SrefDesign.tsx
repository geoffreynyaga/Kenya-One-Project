/*
 * The constraint diagram: how much power each requirement needs at each wing
 * loading, the design point chosen on it, and the engine that covers it.
 */

import { crewedPropulsionAtom } from "../../domain/atoms";
import { ElectricSizing } from "../InitialSizing/ElectricSizing";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAtomValue, useSetAtom } from "jotai";

import { SrefEngineSpec, SrefSizingRequest } from "../../api/srefDesign";
import { getCalculationClient } from "../../api/client";
import { SheetChart } from "../../components/chart/SheetChart";
import { Blocked } from "../../components/sheet/Blocked";
import { Choice } from "../../components/sheet/Choice";
import { DataTable } from "../../components/sheet/DataTable";
import { CarriedRow, EntryRow, ResetButton } from "../../components/sheet/EntryRow";
import { Folded } from "../../components/sheet/Folded";
import { InputSection } from "../../components/sheet/InputSection";
import { listOf } from "../../components/sheet/listOf";
import { Figure, Panel } from "../../components/sheet/Panel";
import { QUIET_BUTTON } from "../../components/sheet/quietButton";
import { Attention, SheetFrame } from "../../components/sheet/SheetFrame";
import { ValueRow } from "../../components/sheet/ValueRow";
import {
  usePersistentState,
  usePersistentValue,
} from "../../hooks/usePersistentState";
import {
  FieldSpec,
  FormField,
  FormValues,
  aerodynamicFields,
  pointFields,
  requirementFields,
  weightFields,
} from "./srefFields";
import {
  computeLocal,
  recommendEngines,
  recommendTurbofans,
} from "./srefCompute";
import { srefFormErrors, toSrefRequest } from "./srefSchema";
import { useSrefSheet } from "./useSrefSheet";
import {
  CONSTRAINT_KEYS,
  CONSTRAINT_LABELS,
  ConstraintKey,
  CURVE_FIELDS,
  DEFAULT_SENSE_STATE,
  evaluatePoint,
  feasibleRegion,
  flippedSenses,
  Sense,
  Senses,
} from "./srefFeasibility";
import {
  aircraftTypeAtom,
  confirmQuantitiesAtom,
  committedStagesAtom,
  powerPerEngineHpAtom,
  powerRequiredHpAtom,
  QuantityStatus,
  quantityStatusesAtom,
  resetQuantitiesAtom,
  selectedEngineAtom,
  sharedNumericQuantity,
  stallLimitWingLoadingAtom,
  thrustToWeightAtom,
  wingAreaM2Atom,
} from "../../domain/atoms";
import { isJetCategory } from "../../data/aircraftTypes";
import { FT2_PER_M2 } from "../../domain/constants";
import { loopsFor } from "../../domain/loops";
import WingGeometryGuide, {
  WingGuideField,
} from "../wingAndAirfoil/WingGeometryGuide";

const STORAGE_KEY = "kenya-one:sref:v1";
/** The solved request, kept so the chart survives a look at another sheet. */
const SOLVED_KEY = "kenya-one:sref:solved:v1";

/**
 * Shown on this sheet but owned upstream: MTOW settles them and carries them
 * forward. Overriding one here confirms it on the keystroke, but confirming
 * Sref must not claim them, and resetting Sref must not un-confirm them.
 */
export const SREF_UPSTREAM_QUANTITY_KEYS = ["mtowLb", "cruiseFraction"];

/**
 * What confirming this sheet confirms. It has to stay the whole of
 * `SREF_FIELD_QUANTITY_KEYS` less the upstream ones — the taxi and climb
 * fractions were missing from here while sitting in that map, so Sref was the
 * only writer of two quantities it never confirmed, and Range blocked on them
 * with nowhere to go. A test holds the two lists together.
 */
export const SREF_QUANTITY_KEYS = [
  "clMax",
  "stallSpeedKcas",
  "aspectRatio",
  "vmaxKnots",
  "cruiseAltitudeFt",
  "propEfficiencyCruise",
  "powerLoading",
  "engineCount",
  "propEfficiencyClimb",
  "propEfficiencyTakeoff",
  "rollingFriction",
  "takeoffGearDrag",
  "cruiseSpeedKnots",
  "cd0",
  "oswaldEfficiency",
  "taxiFraction",
  "climbFraction",
];

export const SREF_FIELD_QUANTITY_KEYS: Partial<Record<FormField, string>> = {
  altitude: "cruiseAltitudeFt",
  clMax: "clMax",
  stallSpeed: "stallSpeedKcas",
  vmax: "vmaxKnots",
  cd0: "cd0",
  aspectRatio: "aspectRatio",
  oswaldEfficiency: "oswaldEfficiency",
  propEfficiencyCruise: "propEfficiencyCruise",
  propEfficiencyClimb: "propEfficiencyClimb",
  propEfficiencyTakeoff: "propEfficiencyTakeoff",
  takeoffGearDrag: "takeoffGearDrag",
  rollingFriction: "rollingFriction",
  designWeight: "mtowLb",
  taxiFraction: "taxiFraction",
  climbFraction: "climbFraction",
  cruiseFraction: "cruiseFraction",
  cruiseSpeed: "cruiseSpeedKnots",
  powerLoading: "powerLoading",
  engineCount: "engineCount",
};

const SECTIONS = {
  REQUIREMENTS: { title: "Requirements", specs: requirementFields },
  AERODYNAMICS: { title: "Aerodynamics", specs: aerodynamicFields },
  WEIGHTS: { title: "Weights and cruise", specs: weightFields },
  "DESIGN POINT": { title: "Design point", specs: pointFields },
} as const;

type SectionKey = keyof typeof SECTIONS;

const SENSE_KEYS = ["stall", ...CONSTRAINT_KEYS] as const;

const SENSE_OPTIONS = [
  { value: "atMost", label: "At most" },
  { value: "atLeast", label: "At least" },
] as const satisfies readonly { value: Sense; label: string }[];

const SENSE_VALUES: Record<
  ConstraintKey | "stall",
  (values: FormValues) => string
> = {
  stall: (v) => `${v.stallSpeed} kt`,
  takeoff: (v) => `${v.takeoffRun} ft`,
  climb: (v) => `${v.rateOfClimb} ft/min`,
  ceiling: (v) => `${v.serviceCeiling} ft`,
  vmax: (v) => `${v.vmax} kt`,
};

const CURVE_DASH = {
  takeoff: undefined,
  climb: "dash",
  ceiling: "dashdot",
  vmax: "dot",
} as const;

interface ViewState {
  openSections: string[];
  engineNumber: number | null;
  senses: Senses;
}

const DEFAULT_VIEW: ViewState = {
  openSections: ["REQUIREMENTS"],
  engineNumber: null,
  senses: DEFAULT_SENSE_STATE,
};

const formatNumber = (value: number, digits = 2) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(
    value
  );

function readable(raw: string): string {
  if (raw.trim() === "" || raw.length <= 8) return raw;
  const value = Number(raw);
  if (!Number.isFinite(value)) return raw;
  return String(Number(value.toPrecision(6)));
}

const engineName = ({ family, name }: SrefEngineSpec) => `${family} ${name}`;

const engineRating = ({ engine_type: type, hp, thrust_lbf: thrust }: SrefEngineSpec) =>
  type === "turbofan"
    ? `${formatNumber(thrust ?? 0, 0)} lb thrust`
    : `${formatNumber(hp, 0)} hp`;

const FIT_COLUMNS = [
  { id: "engine", header: "Engine" },
  { id: "rating", header: "Rating" },
  { id: "spare", header: "Above the need" },
  { id: "weight", header: "Dry weight, lb" },
];

const ENGINE_COLUMNS = [
  { id: "engine", header: "Engine" },
  { id: "type", header: "Type" },
  { id: "rating", header: "Rating" },
  { id: "rpm", header: "Speed, rpm" },
  { id: "overhaul", header: "Between overhauls, h" },
  { id: "weight", header: "Dry weight, lb" },
  { id: "fuel", header: "Fuel" },
];

const LINK =
  "text-left font-medium text-ink underline underline-offset-4 hover:text-ink-body focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

export default function SrefDesign() {
  const { electric } = useAtomValue(crewedPropulsionAtom);
  return electric ? <ElectricSizing stage="sref" /> : <FuelSrefDesign />;
}

function FuelSrefDesign() {
  const {
    values,
    setField,
    commitField,
    overrideField,
    restoreField,
    isOverridden,
    upstreamValue,
    applyDesignWeight,
    carriedDesignWeight,
    reset: resetSheet,
  } = useSrefSheet();

  const [view, setView, resetView] = usePersistentState<ViewState>(
    STORAGE_KEY,
    DEFAULT_VIEW
  );
  const [activeGuideField, setActiveGuideField] =
    useState<WingGuideField | null>(null);
  // While a field is being typed in it shows every digit.
  const [typing, setTyping] = useState<FormField | null>(null);
  const { senses } = view;

  const committedStages = useAtomValue(committedStagesAtom);
  const quantityStatuses = useAtomValue(quantityStatusesAtom);
  const errors = useMemo(() => srefFormErrors(values), [values]);
  const cruiseFractionReady =
    isOverridden("cruiseFraction") ||
    sharedNumericQuantity(quantityStatuses, "cruiseFraction", 0).status ===
      "confirmed";

  const aircraftType = useAtomValue(aircraftTypeAtom);
  const thrustToWeight = useAtomValue(thrustToWeightAtom);
  const jet = isJetCategory(aircraftType);

  const committedWingAreaM2 = useAtomValue(wingAreaM2Atom);
  const committedPowerRequiredHp = useAtomValue(powerRequiredHpAtom);
  const committedPowerPerEngineHp = useAtomValue(powerPerEngineHpAtom);
  const stallLimitWingLoading = useAtomValue(stallLimitWingLoadingAtom);

  const designWeightLb = Number(values.designWeight);
  const wingLoadingValue = Number(values.wingLoading);
  const powerLoadingValue = Number(values.powerLoading);
  const engineCountValue = Number(values.engineCount);

  const wingAreaM2 =
    Number.isFinite(designWeightLb) &&
    designWeightLb > 0 &&
    Number.isFinite(wingLoadingValue) &&
    wingLoadingValue > 0
      ? designWeightLb / wingLoadingValue / FT2_PER_M2
      : committedWingAreaM2;

  const powerRequiredHp =
    Number.isFinite(engineCountValue) && engineCountValue === 0
      ? 0
      : Number.isFinite(designWeightLb) &&
          designWeightLb > 0 &&
          Number.isFinite(powerLoadingValue) &&
          powerLoadingValue > 0
        ? designWeightLb / powerLoadingValue
        : committedPowerRequiredHp;

  const powerPerEngineHp =
    Number.isFinite(engineCountValue) && engineCountValue > 0
      ? powerRequiredHp / engineCountValue
      : engineCountValue === 0
        ? 0
        : committedPowerPerEngineHp;

  const thrustRequiredLbf =
    Number.isFinite(designWeightLb) && designWeightLb > 0
      ? designWeightLb * thrustToWeight
      : 0;
  const thrustPerEngineLbf =
    Number.isFinite(engineCountValue) && engineCountValue > 0
      ? thrustRequiredLbf / engineCountValue
      : 0;

  const weightOverridePending =
    isOverridden("designWeight") &&
    Number.isFinite(designWeightLb) &&
    designWeightLb > 0 &&
    Math.abs(designWeightLb - carriedDesignWeight) > 1;

  const local = useMemo(
    () =>
      computeLocal({
        altitudeFt: Number(values.altitude),
        serviceCeilingFt: Number(values.serviceCeiling),
        designWeightLb: Number(values.designWeight),
        taxiFraction: Number(values.taxiFraction),
        climbFraction: Number(values.climbFraction),
        cruiseFraction: Number(values.cruiseFraction),
        cruiseSpeedKnots: Number(values.cruiseSpeed),
        wingAreaM2,
      }),
    [values, wingAreaM2]
  );

  const [submitted, setSubmitted] =
    usePersistentValue<SrefSizingRequest | null>(SOLVED_KEY, null);

  const query = useQuery({
    queryKey: ["sref-sizing", submitted],
    queryFn: () => getCalculationClient().srefSizing(submitted!),
    enabled: submitted !== null,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  // Engine specifications are immutable reference data.
  const catalog = useQuery({
    queryKey: ["sref-engines"],
    queryFn: () => getCalculationClient().srefEngines(),
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
  });

  const engines = useMemo(() => catalog.data ?? [], [catalog.data]);

  const recommendations = useMemo(
    () =>
      jet
        ? recommendTurbofans(engines, thrustPerEngineLbf)
        : recommendEngines(engines, powerPerEngineHp),
    [engines, jet, powerPerEngineHp, thrustPerEngineLbf]
  );

  const selectedNumber =
    view.engineNumber ?? recommendations[0]?.engine.number ?? null;
  const selectedEngine =
    engines.find((engine) => engine.number === selectedNumber) ?? null;

  const selectEngine = (number: number) =>
    setView((current) => ({ ...current, engineNumber: number }));

  // Downstream stages need only the selected engine's rated data.
  const publishEngine = useSetAtom(selectedEngineAtom);
  const setCommittedStages = useSetAtom(committedStagesAtom);
  const confirmQuantities = useSetAtom(confirmQuantitiesAtom);
  const resetQuantities = useSetAtom(resetQuantitiesAtom);
  useEffect(() => {
    if (selectedEngine === null) return;
    publishEngine({
      number: selectedEngine.number,
      name: selectedEngine.name,
      ratedHp: selectedEngine.hp,
      rpm: selectedEngine.rpm,
      engineType: selectedEngine.engine_type,
      thrustLbf: selectedEngine.thrust_lbf ?? undefined,
      dryWeightLb: selectedEngine.weight_lb,
    });
  }, [publishEngine, selectedEngine]);

  const changeField = (field: FormField, value: string) => {
    // Typing a number is the reader replacing a provisional value, and the
    // atom write already records that. Resetting every quantity here undid it
    // on the same keystroke, so a PROVISIONAL tag could never be cleared by
    // editing. Only the solved result goes stale.
    setField(field, value);
    setSubmitted(null);
    setCommittedStages((current) => ({ ...current, sref: false }));
  };

  const blocked = !cruiseFractionReady || Object.keys(errors).length > 0;

  const confirm = () => {
    if (blocked) return;
    const request = toSrefRequest(values);
    confirmQuantities(SREF_QUANTITY_KEYS);
    setCommittedStages((current) => ({ ...current, sref: true }));
    if (submitted && JSON.stringify(request) === JSON.stringify(submitted)) {
      void query.refetch();
    } else {
      setSubmitted(request);
    }
  };

  const pickPoint = (wingLoading: number, powerLoading: number) => {
    // Rounding can move a boundary point outside the feasible region.
    const next: FormValues = {
      ...values,
      wingLoading: String(wingLoading),
      powerLoading: String(powerLoading),
    };
    setField("wingLoading", next.wingLoading);
    setField("powerLoading", next.powerLoading);
    commitField("wingLoading");
    commitField("powerLoading");

    const nextErrors = srefFormErrors(next);
    if (Object.keys(nextErrors).length > 0) return;
    setSubmitted(toSrefRequest(next));
    confirmQuantities(SREF_QUANTITY_KEYS);
    setCommittedStages((current) => ({ ...current, sref: true }));
  };

  const reset = () => {
    resetSheet();
    resetView();
    setSubmitted(null);
    publishEngine(null);
    resetQuantities(SREF_QUANTITY_KEYS);
    setCommittedStages((current) => ({ ...current, sref: false }));
  };

  const result = query.data;

  const feasibility = useMemo(
    () =>
      result
        ? evaluatePoint(
            result.curves,
            result.stall_limit_wing_loading,
            senses,
            Number(values.wingLoading),
            Number(values.powerLoading)
          )
        : null,
    [result, senses, values.wingLoading, values.powerLoading]
  );

  const region = useMemo(
    () =>
      result
        ? feasibleRegion(result.curves, result.stall_limit_wing_loading, senses)
        : null,
    [result, senses]
  );

  const flipped = useMemo(() => flippedSenses(senses), [senses]);

  const restoreConventionalSenses = () =>
    setView((current) => ({ ...current, senses: DEFAULT_SENSE_STATE }));

  const setSense = (key: ConstraintKey | "stall", sense: Sense) =>
    setView((current) => ({
      ...current,
      senses:
        key === "stall"
          ? { ...current.senses, stall: sense }
          : {
              ...current.senses,
              constraints: { ...current.senses.constraints, [key]: sense },
            },
    }));

  const fieldStatus = (spec: FieldSpec): QuantityStatus | null => {
    const key = SREF_FIELD_QUANTITY_KEYS[spec.field] ?? spec.quantity;
    if (spec.source === "consequence" && !isOverridden(spec.field)) {
      return key
        ? sharedNumericQuantity(quantityStatuses, key, 0).status
        : null;
    }
    if (errors[spec.field]) return "unresolved";
    if (committedStages.sref) return "confirmed";
    if (
      key &&
      sharedNumericQuantity(quantityStatuses, key, 0).status === "confirmed"
    ) {
      return "confirmed";
    }
    return "provisional";
  };

  const toggleSection = (key: string, open: boolean) => {
    setView((current) => {
      const isOpen = current.openSections.includes(key);
      if (isOpen === open) return current;
      return {
        ...current,
        openSections: open
          ? [...current.openSections, key]
          : current.openSections.filter((entry) => entry !== key),
      };
    });
  };

  const focusGuideField = (field: WingGuideField) => {
    const targets: Partial<Record<WingGuideField, FormField>> = {
      wingLoading: "wingLoading",
      aspectRatio: "aspectRatio",
    };
    const target = targets[field];
    setActiveGuideField(field);
    if (!target) return;
    toggleSection(
      target === "wingLoading" ? "DESIGN POINT" : "AERODYNAMICS",
      true
    );
    window.setTimeout(() => {
      document.getElementById(target)?.focus();
    }, 0);
  };

  const guideConfirmed = Boolean(submitted && committedStages.sref);
  const srefGuideValues: Partial<Record<WingGuideField, string>> =
    guideConfirmed
      ? {
          wingLoading: `${formatNumber(Number(values.wingLoading), 2)} lb/ft²`,
          aspectRatio: formatNumber(Number(values.aspectRatio), 2),
          wingAreaM2: `${formatNumber(wingAreaM2, 2)} m²`,
          spanM: `${formatNumber(
            Math.sqrt(wingAreaM2 * Number(values.aspectRatio)),
            2
          )} m`,
        }
      : {};

  const srefGuide = (active: WingGuideField | null = activeGuideField) => (
    <WingGeometryGuide
      active={active}
      mode="sref"
      onSelect={focusGuideField}
      values={srefGuideValues}
    />
  );

  const withGeometryGuide = (
    spec: FieldSpec
  ): FieldSpec & { guide?: ReactNode } =>
    spec.field === "wingLoading" || spec.field === "aspectRatio"
      ? { ...spec, guide: srefGuide(spec.field) }
      : spec;

  const row = (rawSpec: FieldSpec) => {
    const spec = withGeometryGuide(rawSpec);
    const { field } = spec;
    const overridden = isOverridden(field);
    const status = fieldStatus(spec);
    const raw = values[field];
    const [loop] = spec.quantity ? loopsFor(spec.quantity) : [];
    const hint = loop
      ? { ...spec, body: `${spec.body} ${loop.because}` }
      : spec;

    if (spec.source === "consequence" && !overridden)
      return (
        <CarriedRow
          key={field}
          id={field}
          spec={hint}
          value={readable(raw)}
          confirmed={status !== "unresolved"}
          tag={
            <span className="block text-small font-normal text-ink-muted">
              {status === "provisional" ? "Estimate. " : null}
              {loop ? `${loop.label}. ` : null}
              <button
                type="button"
                aria-label={`Replace ${spec.label}`}
                className="underline underline-offset-2 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
                onClick={() => overrideField(field)}
              >
                Replace
              </button>
            </span>
          }
        />
      );

    const calculated =
      field === "wingLoading" ? stallLimitWingLoading : upstreamValue(field);
    return (
      <div key={field}>
        <EntryRow
          id={field}
          spec={hint}
          value={typing === field ? raw : readable(raw)}
          error={errors[field] ?? null}
          estimate={status === "provisional"}
          onChange={(next) => {
            setTyping(field);
            changeField(field, next);
          }}
          onBlur={() => {
            setTyping(null);
            commitField(field);
          }}
        />
        {overridden ? (
          <div className="flex items-center justify-between gap-2.5 px-5 pb-1.5 text-small text-ink-muted">
            {calculated === null
              ? "Replaces the calculated value."
              : `${field === "wingLoading" ? "The stall limit is" : "Calculated as"} ${readable(String(calculated))}.`}
            <button
              type="button"
              aria-label={`Restore ${spec.label}`}
              className={QUIET_BUTTON}
              onClick={() => restoreField(field)}
            >
              Use it
            </button>
          </div>
        ) : null}
      </div>
    );
  };

  const section = (key: SectionKey) => {
    const { title, specs } = SECTIONS[key];
    const statuses = specs.map(fieldStatus);
    return (
      <InputSection
        onToggle={(open) => toggleSection(key, open)}
        open={view.openSections.includes(key)}
        provisional={statuses.filter((s) => s === "provisional").length}
        title={title}
        unresolved={statuses.filter((s) => s === "unresolved").length}
      >
        {specs.map(row)}
      </InputSection>
    );
  };

  const entries = (
    <>
      {section("REQUIREMENTS")}
      <InputSection
        open={view.openSections.includes("SENSES")}
        onToggle={(open) => toggleSection("SENSES", open)}
        title="Least or most allowed"
      >
        <p className="m-0 px-5 pb-1.5 text-small text-ink-muted">
          Says whether each requirement is the least you accept or the most.
        </p>
        {SENSE_KEYS.map((key) => (
          <Choice
            key={key}
            label={key === "stall" ? "Stall speed" : CONSTRAINT_LABELS[key]}
            note={SENSE_VALUES[key](values)}
            options={SENSE_OPTIONS}
            value={key === "stall" ? senses.stall : senses.constraints[key]}
            onChange={(sense) => setSense(key, sense)}
          />
        ))}
        {flipped.length ? (
          <div className="px-5 py-2">
            {flipped.map((sense) => (
              <p key={sense.key} className="m-0 mb-2 text-small">
                {sense.label} is {sense.meaning}.
              </p>
            ))}
            <button
              type="button"
              className={QUIET_BUTTON}
              onClick={restoreConventionalSenses}
            >
              Go back to the usual reading
            </button>
          </div>
        ) : null}
      </InputSection>
      {section("AERODYNAMICS")}
      {section("WEIGHTS")}
      {section("DESIGN POINT")}
      <ResetButton onClick={reset}>Reset wing area entries</ResetButton>
    </>
  );

  if (submitted === null || !result || !feasibility || !region) {
    const estimates = Object.values(SECTIONS).flatMap(({ specs }) =>
      specs.filter((spec) => fieldStatus(spec) === "provisional")
    ).length;
    return (
      <SheetFrame
        title="Wing area and power"
        attention={
          submitted === null && !blocked ? (
            <Attention
              title={
                estimates
                  ? `${estimates} estimate${estimates === 1 ? "" : "s"} to confirm`
                  : "Later sheets wait for this one"
              }
              action="Confirm wing area"
              onAction={confirm}
            >
              Check the entries, then confirm them to see the wing area and the
              power.
            </Attention>
          ) : null
        }
        results={
          blocked
            ? ["Wing area", "Power needed"].map((label) => ({
                label,
                value: null,
              }))
            : []
        }
        entries={entries}
      >
        {blocked ? (
          <Blocked
            waiting={[
              ...(cruiseFractionReady
                ? []
                : [{ path: "mtow", need: "cruise fraction" }]),
              ...Object.values(SECTIONS).flatMap(({ specs }) =>
                specs
                  .filter(({ field }) => errors[field])
                  .map(({ label }) => ({ path: null, need: label }))
              ),
            ]}
          />
        ) : null}
        {submitted !== null && query.isPending ? (
          <p className="m-0" role="status">
            Calculating…
          </p>
        ) : null}
        {submitted !== null && query.isError ? (
          <div
            role="alert"
            className="flex max-w-[80ch] flex-col items-start gap-3 rounded-lg bg-accent-wash px-5 py-4 text-accent-dark"
          >
            {query.error.message}
            <button
              type="button"
              className={QUIET_BUTTON}
              onClick={() => void query.refetch()}
            >
              Try again
            </button>
          </div>
        ) : null}
      </SheetFrame>
    );
  }

  const { curves, stall_limit_wing_loading: stallLimit } = result;
  const x = curves.map((point) => point.wing_loading);
  const highest = Math.max(
    ...curves.flatMap((point) =>
      CONSTRAINT_KEYS.map((key) => point[CURVE_FIELDS[key]] as number)
    )
  );
  const picked = {
    wingLoading: submitted.design_point.wing_loading_lb_per_ft2,
    powerLoading: submitted.design_point.power_loading_lb_per_hp,
  };
  const { optimum } = region;
  const atOptimum =
    optimum !== null &&
    Math.abs(optimum.wingLoading - picked.wingLoading) < 1e-6 &&
    Math.abs(optimum.powerLoading - picked.powerLoading) < 1e-6;
  const { ceilingWp } = feasibility;
  const missed = listOf(feasibility.violations.map(({ label }) => label));
  const engineButton = (engine: SrefEngineSpec) => (
    <button
      type="button"
      aria-pressed={engine.number === selectedNumber}
      className={LINK}
      onClick={() => selectEngine(engine.number)}
    >
      {engineName(engine)}
    </button>
  );

  return (
    <SheetFrame
      title={
        feasibility.feasible
          ? `The wing needs ${formatNumber(wingAreaM2)} m² and ${formatNumber(powerRequiredHp, 0)} hp`
          : `This design point misses the ${missed.charAt(0).toLowerCase()}${missed.slice(1)} requirement${feasibility.violations.length === 1 ? "" : "s"}`
      }
      note={`At ${formatNumber(picked.wingLoading)} lb/ft² and ${formatNumber(picked.powerLoading)} lb/hp, for a takeoff weight of ${formatNumber(Number(values.designWeight), 0)} lb.`}
      attention={
        !feasibility.feasible ? (
          <Attention
            title="The design point is not allowed"
            action={
              ceilingWp === null
                ? undefined
                : `Use ${formatNumber(ceilingWp)} lb/hp`
            }
            onAction={() =>
              ceilingWp !== null &&
              pickPoint(Number(values.wingLoading), ceilingWp)
            }
          >
            {feasibility.violations
              .map(({ label, requires }) => `${label} needs ${requires}.`)
              .join(" ")}
          </Attention>
        ) : weightOverridePending ? (
          <Attention
            title={`Other sheets still use ${formatNumber(carriedDesignWeight, 0)} lb`}
            action={`Use ${formatNumber(designWeightLb, 0)} lb across design`}
            onAction={applyDesignWeight}
          >
            Wing area here uses the replaced takeoff weight of{" "}
            {formatNumber(designWeightLb, 0)} lb. Apply it so the 3D layout and
            downstream sheets match.
          </Attention>
        ) : null
      }
      results={[
        { label: "Wing area", value: `${formatNumber(wingAreaM2)} m²` },
        ...(jet
          ? [
              {
                label: "Thrust needed",
                value: `${formatNumber(thrustRequiredLbf, 0)} lb`,
              },
              {
                label: "Each engine",
                value: `${formatNumber(thrustPerEngineLbf, 0)} lb`,
              },
            ]
          : [
              {
                label: "Power needed",
                value: `${formatNumber(powerRequiredHp, 1)} hp`,
              },
              {
                label: "Each engine",
                value: `${formatNumber(powerPerEngineHp, 1)} hp`,
              },
            ]),
        ...(selectedEngine
          ? [{ label: "Engine", value: engineName(selectedEngine) }]
          : []),
      ]}
      beforeEntries={
        <section aria-label="Allowed area" className="px-5 py-[18px]">
          <h2 className="m-0 text-[16px] font-semibold text-ink">
            Smallest wing and least power
          </h2>
          {optimum ? (
            <>
              <p className="m-0 mt-1">
                {formatNumber(optimum.wingLoading)} lb/ft² and{" "}
                {formatNumber(optimum.powerLoading)} lb/hp still meet every
                requirement. That is{" "}
                {formatNumber(
                  Number(values.designWeight) / optimum.wingLoading / FT2_PER_M2
                )}{" "}
                m² and{" "}
                {formatNumber(
                  Number(values.designWeight) / optimum.powerLoading,
                  0
                )}{" "}
                hp.
              </p>
              {atOptimum ? null : (
                <button
                  type="button"
                  className={`${QUIET_BUTTON} mt-3`}
                  onClick={() =>
                    pickPoint(optimum.wingLoading, optimum.powerLoading)
                  }
                >
                  Use this point
                </button>
              )}
            </>
          ) : (
            <p className="m-0 mt-1 text-accent-dark">
              No wing loading meets every requirement at once. Relax one of
              them.
            </p>
          )}
        </section>
      }
      entries={entries}
    >
      <Figure
        id="sref-constraints"
        title="Power loading each requirement allows"
        body="A higher wing loading means a smaller wing, and a higher power loading means a smaller engine. The light area meets every requirement."
        cite="Gudmundsson §3.2"
        aside="Click the chart to move the design point"
      >
        <SheetChart
          label={`The design point is at ${formatNumber(picked.wingLoading)} pounds per square foot and ${formatNumber(picked.powerLoading)} pounds per horsepower, ${feasibility.feasible ? "inside" : "outside"} the allowed area.`}
          x="Wing loading, lb/ft²"
          y="Power loading, lb/hp"
          height={440}
          area={region.outline}
          onPick={pickPoint}
          lines={[
            ...CONSTRAINT_KEYS.map((key) => ({
              name: CONSTRAINT_LABELS[key],
              x,
              y: curves.map((point) => point[CURVE_FIELDS[key]] as number),
              dash: CURVE_DASH[key],
            })),
            {
              name: "Stall limit",
              x: [stallLimit, stallLimit],
              y: [0, highest],
              marker: true,
            },
          ]}
          points={[
            {
              name: "Design point",
              x: picked.wingLoading,
              y: picked.powerLoading,
              main: true,
              over: !feasibility.feasible,
            },
            ...(optimum && !atOptimum
              ? [
                  {
                    name: "Smallest wing",
                    x: optimum.wingLoading,
                    y: optimum.powerLoading,
                  },
                ]
              : []),
          ]}
        />
      </Figure>

      <Panel
        flush
        title={
          jet
            ? `Engines closest to ${formatNumber(thrustPerEngineLbf, 0)} lb thrust`
            : `Engines closest to ${formatNumber(powerPerEngineHp, 1)} hp`
        }
      >
        {catalog.isError ? (
          <p role="alert" className="m-0 px-5 pb-4 text-accent-dark">
            {catalog.error.message}
          </p>
        ) : null}
        {catalog.isPending ? (
          <p role="status" className="m-0 px-5 pb-4">
            Loading the engines…
          </p>
        ) : null}
        {catalog.data && !recommendations.length ? (
          <p className="m-0 px-5 pb-4">
            {jet
              ? "No turbofan listed here delivers this much static thrust."
              : "No engine listed here has this much power."}
          </p>
        ) : null}
        {recommendations.length ? (
          <DataTable
            columns={FIT_COLUMNS}
            rows={recommendations.map(({ engine, margin }) => ({
              id: String(engine.number),
              chosen: engine.number === selectedNumber,
              cells: {
                engine: engineButton(engine),
                rating: engineRating(engine),
                spare: `${formatNumber(margin * 100, 0)}%`,
                weight: formatNumber(engine.weight_lb, 0),
              },
            }))}
          />
        ) : null}
      </Panel>

      {engines.length ? (
        <Folded title="All engines">
          <DataTable
            columns={ENGINE_COLUMNS}
            rows={engines.map((engine) => ({
              id: String(engine.number),
              chosen: engine.number === selectedNumber,
              cells: {
                engine: engineButton(engine),
                type:
                  engine.engine_type.charAt(0).toUpperCase() +
                  engine.engine_type.slice(1),
                rating: engineRating(engine),
                rpm: engine.rpm === 0 ? "" : formatNumber(engine.rpm, 0),
                overhaul: formatNumber(engine.tbo_hours, 0),
                weight: formatNumber(engine.weight_lb, 0),
                fuel: engine.fuel_grade ?? "100LL",
              },
            }))}
          />
        </Folded>
      ) : null}

      <Panel title="At cruise altitude">
        <dl className="m-0">
          <ValueRow
            id="sref-density"
            label="Air density"
            value={`${local.rhoAltitude.toFixed(6)} slug/ft³`}
          />
          <ValueRow
            id="sref-sigma"
            label="Density over sea level"
            value={local.sigma.toFixed(4)}
          />
          <ValueRow
            id="sref-cruise-cl"
            label="Cruise lift coefficient"
            value={local.cruiseCl.toFixed(4)}
          />
        </dl>
      </Panel>
    </SheetFrame>
  );
}
