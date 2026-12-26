/*
 * Bridges the tail-sizing sheet to the design graph.
 *
 * The wing is settled by the time this sheet is reached, so the reference
 * area, chord and span come from it. What this sheet chooses is the tail arm,
 * and with it the tail areas that arm implies.
 */
import { useAtomValue, useSetAtom } from "jotai";
import { useEffect, useMemo } from "react";

import {
  aircraftTypeAtom,
  confirmQuantitiesAtom,
  fuselageDiameterMAtom,
  fuselageLengthMAtom,
  horizontalTailAreaM2Atom,
  horizontalTailSweepDegAtom,
  horizontalTailTaperAtom,
  meanChordMAtom,
  sweepQuarterChordDegAtom,
  tailArmFtAtom,
  tailArmMAtom,
  tailConeRootRadiusMAtom,
  tailConeTipRadiusMAtom,
  taperRatioAtom,
  thicknessToChordAtom,
  verticalTailAreaM2Atom,
  verticalTailSweepDegAtom,
  verticalTailTaperAtom,
  wingAreaM2Atom,
  wingspanMAtom,
} from "../../../domain/atoms";
import { M_PER_FT } from "../../../domain/constants";
import {
  ArmFraction,
  RAYMER_ARM_FRACTIONS,
  TAIL_VOLUMES,
  TailSizingInputs,
  TailSizingResult,
  armFraction,
  armFractionKeyFor,
  combinedTailSizing,
  horizontalTailSizing,
  SADRAEY_KC,
  raymerTailArm,
  sadraeyTailArm,
  surfaceFor,
  verticalTailSizing,
  wettedAreaAt,
} from "../../../domain/tailSizing";
import { isJetCategory } from "../../../data/aircraftTypes";
import { usePersistentState } from "../../../hooks/usePersistentState";
import type { TailSurroundings } from "./TailGeometry";

export type MethodKey =
  | "raymer"
  | "sadraey"
  | "horizontal"
  | "vertical"
  | "combined";

export interface Method {
  key: MethodKey;
  label: string;
  cite: string;
  /** What the method optimises, in one line. */
  because: string;
  result: TailSizingResult;
}

export interface TailArmView {
  aircraftType?: string;
  htVolume: number;
  vtVolume: number;
  htAspectRatio: number;
  vtAspectRatio: number;
  armFractionKey: string;
  /** Sadraey's correction factor, Eq. (6.47). */
  kc: number;
  /** Which method the reader carried forward, if any. */
  chosen: MethodKey | null;
  openSections: Record<SectionKey, boolean>;
}

const SECTION_DEFAULTS = { volumes: true, tails: true, cone: true, carried: false };
export type SectionKey = keyof typeof SECTION_DEFAULTS;

const VIEW_KEY = "kenya-one:tail-arm:v1";

/**
 * A fresh sheet takes the tail volumes for this class of aeroplane and the
 * arm fraction for where its engine is. Both are starting points to be argued
 * with, not answers — which is why they are editable.
 */
function defaultsFor(aircraftType: string): TailArmView {
  const volumes = TAIL_VOLUMES[aircraftType] ?? TAIL_VOLUMES.GA_Single;
  return {
    aircraftType,
    htVolume: volumes.ht,
    vtVolume: volumes.vt,
    htAspectRatio: 4,
    vtAspectRatio: 1.5,
    kc: isJetCategory(aircraftType) ? 1.2 : SADRAEY_KC.gaProp,
    armFractionKey: armFractionKeyFor(aircraftType),
    chosen: null,
    openSections: SECTION_DEFAULTS,
  };
}

export function useTailArmSheet() {
  const aircraftType = useAtomValue(aircraftTypeAtom);
  const wingArea = useAtomValue(wingAreaM2Atom);
  const meanChord = useAtomValue(meanChordMAtom);
  const span = useAtomValue(wingspanMAtom);
  const fuselageLength = useAtomValue(fuselageLengthMAtom);
  const fuselageDiameter = useAtomValue(fuselageDiameterMAtom);
  const rootRadius = useAtomValue(tailConeRootRadiusMAtom);
  const tipRadius = useAtomValue(tailConeTipRadiusMAtom);

  const surroundings: TailSurroundings = {
    fuselageLength,
    wingTaper: useAtomValue(taperRatioAtom),
    wingSweepDeg: useAtomValue(sweepQuarterChordDegAtom),
    wingThicknessRatio: useAtomValue(thicknessToChordAtom),
    tailplaneTaper: useAtomValue(horizontalTailTaperAtom),
    tailplaneSweepDeg: useAtomValue(horizontalTailSweepDegAtom),
    finTaper: useAtomValue(verticalTailTaperAtom),
    finSweepDeg: useAtomValue(verticalTailSweepDegAtom),
  };

  const carriedArm = useAtomValue(tailArmMAtom);

  const publishArmFt = useSetAtom(tailArmFtAtom);
  const publishHtArea = useSetAtom(horizontalTailAreaM2Atom);
  const publishVtArea = useSetAtom(verticalTailAreaM2Atom);
  const confirmQuantities = useSetAtom(confirmQuantitiesAtom);

  const [view, setView, resetView] = usePersistentState<TailArmView>(
    VIEW_KEY,
    defaultsFor(aircraftType)
  );

  // When the user changes aircraft class, refresh class-keyed defaults
  // (Raymer Table 6.4 volumes, arm fraction, and Sadraey Kc).
  useEffect(() => {
    if (view.aircraftType && view.aircraftType !== aircraftType) {
      setView((current) => ({
        ...defaultsFor(aircraftType),
        openSections: current.openSections,
      }));
    }
  }, [aircraftType, setView, view.aircraftType]);

  const inputs: TailSizingInputs = useMemo(
    () => ({
      wingArea,
      meanChord,
      span,
      htVolume: view.htVolume,
      vtVolume: view.vtVolume,
      rootRadius,
      tipRadius,
      htAspectRatio: view.htAspectRatio,
      vtAspectRatio: view.vtAspectRatio,
    }),
    [
      meanChord,
      rootRadius,
      span,
      tipRadius,
      view.htAspectRatio,
      view.htVolume,
      view.vtAspectRatio,
      view.vtVolume,
      wingArea,
    ]
  );

  const fraction: ArmFraction =
    armFraction(view.armFractionKey) ?? RAYMER_ARM_FRACTIONS[0];

  const methods: Method[] = useMemo(() => {
    /*
     * Each method decides an arm and nothing else. Both surfaces are then
     * sized at that arm, which is what makes the four rows comparable — and
     * what the book itself does: Example 11-8 optimises on the horizontal
     * tail, then sizes the fin at the arm that produced. A row showing only
     * the surface its own equation optimised understates its wetted area and
     * reads as though the methods disagree far more than they do.
     */
    const sizedAt = (arm: number): TailSizingResult => {
      const at = wettedAreaAt(inputs, arm, "both");
      return {
        arm,
        horizontal: surfaceFor(at.htArea, inputs.htAspectRatio),
        vertical: surfaceFor(at.vtArea, inputs.vtAspectRatio),
        coneArea: at.coneArea,
        wettedArea: at.wettedArea,
      };
    };

    const [low, high] = [fraction.low, fraction.high].map(
      (part) => `${Math.round(part * 100)}%`
    );
    const share = low === high ? low : `The middle of ${low} to ${high}`;

    return [
      {
        key: "raymer" as const,
        label: "Share of the fuselage length",
        cite: "Raymer p. 160",
        because: `${share} of the length. ${fraction.because}`,
        result: sizedAt(raymerTailArm(fuselageLength, fraction).arm),
      },
      {
        key: "sadraey" as const,
        label: "Least area, without the fin",
        cite: "Sadraey Eq. (6.47)",
        because:
          "Takes the rear fuselage as a cone as long as the arm and leaves the fin out. The correction factor allows for both.",
        result: sizedAt(
          sadraeyTailArm(inputs, fuselageDiameter, view.kc).arm
        ),
      },
      {
        key: "horizontal" as const,
        label: "Least area for the tailplane",
        cite: "Gudmundsson Eq. (11-40)",
        because:
          "The least wetted area for the tailplane volume alone. The fin is then sized at that arm.",
        result: sizedAt(horizontalTailSizing(inputs).arm),
      },
      {
        key: "vertical" as const,
        label: "Least area for the fin",
        cite: "Gudmundsson Eq. (11-48)",
        because:
          "The least wetted area for the fin volume alone, for a design with a large fin. The tailplane is then sized at that arm.",
        result: sizedAt(verticalTailSizing(inputs).arm),
      },
      {
        key: "combined" as const,
        label: "Least area for both",
        cite: "Gudmundsson Eq. (11-56)",
        because:
          "Both volumes at once. Use it when the tailplane and the fin sit at nearly the same place, as on a conventional tail.",
        result: combinedTailSizing(inputs),
      },
    ];
  }, [fraction, fuselageDiameter, fuselageLength, inputs, view.kc]);

  const chosen = methods.find((method) => method.key === view.chosen) ?? null;

  return {
    inputs,
    fraction,
    methods,
    chosen,
    fuselageLength,
    surroundings,
    /** The arm the other sheets use, m. */
    carriedArm,
    view,
    setField: <K extends keyof TailArmView>(field: K, value: TailArmView[K]) =>
      setView((current) => ({ ...current, [field]: value })),
    toggleSection: (key: SectionKey, open: boolean) =>
      setView((current) =>
        current.openSections[key] === open
          ? current
          : { ...current, openSections: { ...current.openSections, [key]: open } }
      ),
    /**
     * Carrying a method forward is what settles the arm. It also publishes the
     * tail areas that arm implies, because the aileron and rudder sheets have
     * been reading estimates in their place.
     */
    carryForward: (key: MethodKey) => {
      const method = methods.find((entry) => entry.key === key);
      if (!method) return;
      setView((current) => ({ ...current, chosen: key }));
      publishArmFt(method.result.arm / M_PER_FT);
      if (method.result.horizontal) {
        publishHtArea(method.result.horizontal.area);
      }
      if (method.result.vertical) {
        publishVtArea(method.result.vertical.area);
      }
      confirmQuantities(["tailArmFt"]);
    },
    reset: () => resetView(),
  };
}
