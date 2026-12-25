import { useAtom, useAtomValue } from "jotai";
import { useMemo, useState } from "react";

import { upstreamWaiting, type Waiting } from "../../../components/sheet/waiting";
import {
  aspectRatioAtom,
  cd0Atom,
  cdTakeoffAtom,
  takeoffGearDragAtom,
  inducedDragFactorAtom,
  clMaxAtom,
  committedStagesAtom,
  cruiseSpeedKnotsAtom,
  engineCountAtom,
  hubDiameterRatioAtom,
  installedPowerBhpAtom,
  mtowLbAtom,
  oswaldEfficiencyAtom,
  propellerDiameterFtAtom,
  propEfficiencyCruiseAtom,
  propEfficiencyTakeoffAtom,
  quantityStatusesAtom,
  rollingFrictionAtom,
  SelectedEngine,
  selectedEngineAtom,
  sharedNumericQuantity,
  stallSpeedKcasAtom,
  vmaxKnotsAtom,
  wingAreaM2Atom,
} from "../../../domain/atoms";
import { SEA_LEVEL_DENSITY_SLUG_FT3 } from "../../../domain/constants";
import { usePersistentState } from "../../../hooks/usePersistentState";
import {
  estimatePropellerDiameter,
  PropellerDiameterEstimate,
} from "../../../domain/propellerSizing";
import { TakeoffInputs, takeoffEntrySchemas } from "./takeoffSchema";

export type EntryField =
  | "propellerDiameterFt"
  | "hubDiameterRatio"
  | "propEfficiencyMax"
  | "rollingCl"
  | "propEfficiencyRapid"
  | "obstacleHeightFt";

type LocalField = Exclude<
  EntryField,
  | "propellerDiameterFt"
  | "hubDiameterRatio"
>;

const ENTRY_DEFAULTS: Record<LocalField, number> = {
  propEfficiencyMax: 0,
  rollingCl: NaN,
  propEfficiencyRapid: 0,
  obstacleHeightFt: 0,
};

const ENTRY_KEY = "kenya-one:takeoff:entry:v2";
const SECTIONS_KEY = "kenya-one:takeoff:sections:v2";

const SECTION_DEFAULTS = {
  propeller: true,
  run: false,
  carried: false,
};

export type SectionKey = keyof typeof SECTION_DEFAULTS;

export interface TakeoffSheet {
  inputs: TakeoffInputs;
  engine: SelectedEngine | null;
  propellerDiameterEstimate: PropellerDiameterEstimate | null;
  upstreamResolved: { mtow: boolean; sref: boolean };
  /** What other sheets still owe this one. */
  waiting: Waiting[];
  entryText: (field: EntryField) => string;
  entryError: (field: EntryField) => string | null;
  setEntry: (field: EntryField, value: string) => void;
  openSections: Record<SectionKey, boolean>;
  toggleSection: (key: SectionKey, open: boolean) => void;
  reset: () => void;
}

export function useTakeoffSheet(): TakeoffSheet {
  const maxRatedPowerBhp = useAtomValue(installedPowerBhpAtom);
  const engineCount = useAtomValue(engineCountAtom);
  const oswaldEfficiency = useAtomValue(oswaldEfficiencyAtom);
  const cdMin = useAtomValue(cd0Atom);
  const aspectRatio = useAtomValue(aspectRatioAtom);
  const mtowLb = useAtomValue(mtowLbAtom);
  const wingAreaM2 = useAtomValue(wingAreaM2Atom);
  const clMax = useAtomValue(clMaxAtom);
  const stallSpeedKcas = useAtomValue(stallSpeedKcasAtom);
  const cruiseSpeedKcas = useAtomValue(cruiseSpeedKnotsAtom);
  const maxSpeedKcas = useAtomValue(vmaxKnotsAtom);
  const groundFrictionCoefficient = useAtomValue(rollingFrictionAtom);
  const cdTakeoff = useAtomValue(cdTakeoffAtom);
  const induced = useAtomValue(inducedDragFactorAtom);
  const gearDrag = useAtomValue(takeoffGearDragAtom);
  const [propellerDiameterFt, setPropellerDiameterFt] = useAtom(
    propellerDiameterFtAtom
  );
  const [hubDiameterRatio, setHubDiameterRatio] = useAtom(hubDiameterRatioAtom);
  const propEfficiencyCruise = useAtomValue(propEfficiencyCruiseAtom);
  const propEfficiencyTakeoff = useAtomValue(propEfficiencyTakeoffAtom);
  const engine = useAtomValue(selectedEngineAtom);
  const committedStages = useAtomValue(committedStagesAtom);
  const quantityStatuses = useAtomValue(quantityStatusesAtom);

  const [entry, setEntryState, resetEntry] = usePersistentState<
    Record<LocalField, number>
  >(ENTRY_KEY, ENTRY_DEFAULTS);
  const [drafts, setDrafts] = useState<Partial<Record<EntryField, string>>>({});
  const [openSections, setOpenSections, resetSections] = usePersistentState<
    Record<SectionKey, boolean>
  >(SECTIONS_KEY, SECTION_DEFAULTS);

  const speedStatus = sharedNumericQuantity(
    quantityStatuses,
    "vmaxKnots",
    maxSpeedKcas
  ).status;
  const propellerDiameterEstimate = engine
    ? estimatePropellerDiameter({
        ratedPowerBhp: engine.ratedHp,
        ratedRpm: engine.rpm,
        forwardSpeedKtas:
          speedStatus === "confirmed" ? maxSpeedKcas : undefined,
      })
    : null;
  const diameterStatus = sharedNumericQuantity(
    quantityStatuses,
    "propellerDiameterFt",
    propellerDiameterFt
  ).status;
  const effectivePropellerDiameterFt =
    diameterStatus === "confirmed" ||
    (diameterStatus === "provisional" && propellerDiameterFt > 0)
      ? propellerDiameterFt
      : (propellerDiameterEstimate?.threeBladeFt ?? propellerDiameterFt);

  const inputs = useMemo<TakeoffInputs>(
    () => ({
      ...entry,
      rollingCd: Number.isFinite(entry.rollingCl)
        ? cdMin + gearDrag + induced * entry.rollingCl ** 2
        : undefined,
      propellerDiameterFt: effectivePropellerDiameterFt,
      hubDiameterRatio,
      propEfficiencyCruise,
      propEfficiencyTakeoff,
      maxRatedPowerBhp,
      cruiseSpeedKcas,
      maxSpeedKcas,
      engineCount,
      oswaldEfficiency,
      cdMin,
      aspectRatio,
      mtowLb,
      wingAreaM2,
      clMax,
      stallSpeedKcas,
      groundFrictionCoefficient,
      cdTakeoff,
      seaLevelDensity: SEA_LEVEL_DENSITY_SLUG_FT3,
    }),
    [
      entry,
      gearDrag,
      induced,
      effectivePropellerDiameterFt,
      hubDiameterRatio,
      propEfficiencyCruise,
      propEfficiencyTakeoff,
      maxRatedPowerBhp,
      cruiseSpeedKcas,
      maxSpeedKcas,
      engineCount,
      oswaldEfficiency,
      cdMin,
      aspectRatio,
      mtowLb,
      wingAreaM2,
      clMax,
      stallSpeedKcas,
      groundFrictionCoefficient,
      cdTakeoff,
    ]
  );

  return {
    inputs,
    engine,
    propellerDiameterEstimate,
    upstreamResolved: {
      mtow: committedStages.mtow,
      sref: committedStages.sref && engine !== null,
    },
    waiting: upstreamWaiting({
      committed: committedStages,
      engine,
      stages: ["mtow", "sref"],
      statuses: quantityStatuses,
      quantities: [
        ["mtowLb", "Maximum takeoff weight"],
        ["clMax", "Maximum lift coefficient"],
        ["stallSpeedKcas", "Stall speed"],
        ["aspectRatio", "Aspect ratio"],
        ["vmaxKnots", "Maximum speed"],
        ["cruiseSpeedKnots", "Cruise speed"],
        ["propEfficiencyCruise", "Cruise propeller efficiency"],
        ["propEfficiencyTakeoff", "Propeller efficiency on the run"],
        ["engineCount", "Engine count"],
        ["oswaldEfficiency", "Span efficiency"],
        ["cd0", "Minimum drag coefficient"],
        ["rollingFriction", "Rolling friction"],
        ["takeoffGearDrag", "Takeoff gear drag"],
      ],
    }),
    entryText: (field) => {
      if (drafts[field] !== undefined) return drafts[field] ?? "";
      if (field === "propellerDiameterFt" && diameterStatus !== "confirmed") {
        return propellerDiameterEstimate
          ? String(propellerDiameterEstimate.threeBladeFt)
          : "";
      }
      return Number.isFinite(inputs[field]) ? String(inputs[field]) : "";
    },
    entryError: (field) => {
      const error = validateEntry(
        field,
        drafts[field] ??
          (Number.isFinite(inputs[field]) ? String(inputs[field]) : "")
      );
      if (error) return error;
      if (field === "propellerDiameterFt" || field === "hubDiameterRatio") {
        const quantity = sharedNumericQuantity(
          quantityStatuses,
          field,
          inputs[field]
        );
        if (quantity.status === "confirmed") return null;
        if (field === "propellerDiameterFt" && propellerDiameterEstimate) {
          return "Confirm or replace this estimate.";
        }
        if (quantity.status === "unresolved") return "Enter a value.";
        return "Confirm or replace this estimate.";
      }
      return null;
    },
    setEntry: (field, raw) => {
      setDrafts((current) => ({ ...current, [field]: raw }));
      if (validateEntry(field, raw)) return;
      const value = Number(raw);
      if (field === "propellerDiameterFt") {
        setPropellerDiameterFt(value);
        return;
      }
      if (field === "hubDiameterRatio") {
        setHubDiameterRatio(value);
        return;
      }
      setEntryState((current) => ({ ...current, [field]: value }));
    },
    openSections,
    toggleSection: (key, open) =>
      setOpenSections((current) =>
        current[key] === open ? current : { ...current, [key]: open }
      ),
    reset: () => {
      resetEntry();
      resetSections();
      setDrafts({});
    },
  };
}

function validateEntry(field: EntryField, raw: string): string | null {
  const parsed = takeoffEntrySchemas[field].safeParse(raw);
  return parsed.success ? null : parsed.error.issues[0]?.message ?? "Enter a value.";
}
