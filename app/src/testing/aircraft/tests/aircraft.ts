import { createStore } from "jotai/vanilla";
import { z } from "zod";
import { calculateMtowSizing } from "../../../compute/mtowSizing";
import { calculateSref } from "../../../compute/srefSizing";
import {
  type MethodName,
  solvedMethods,
} from "../../../containers/InitialSizing/methods";
import {
  deriveMission,
  missionCurves,
  missionVerdict,
} from "../../../containers/performanceConstraints/missionCompute";
import { toSrefRequest } from "../../../containers/sref/srefSchema";
import type { FormValues } from "../../../containers/sref/srefFields";
import * as A from "../../../domain/atoms";
import { M_PER_FT, FT2_PER_M2 } from "../../../domain/constants";
import {
  layoutInputsAtom,
  resolvedPlanformAtom,
} from "../../../domain/layoutInputs";
import { raymerOswaldEfficiency } from "../../../domain/missionUtils";
import { combinedTailSizing } from "../../../domain/tailSizing";
import profiles from "./aircraft.json";

// Synthetic single-engine designs. Only choices enter the fixture.
const pos = z.number().positive(),
  fraction = pos.max(1);
const choices = z
  .strictObject({
    name: z.string().trim().min(1),
    chosenLengthM: pos.optional(),
    outsideWidthFt: pos.optional(),
    rangeKm: pos,
    passengers: z.int().nonnegative(),
    crew: z.int().positive(),
    altitudeFt: pos,
    cruiseKtas: pos,
    vmaxKt: pos,
    stallKcas: pos,
    aspectRatio: pos,
    taper: pos,
    cd0: pos,
    clMax: pos,
    wingLoadingPsf: pos,
    powerLoadingLbHp: pos,
    cruiseEfficiency: fraction,
    takeoffEfficiency: fraction,
    climbEfficiency: fraction,
    taxiFraction: fraction,
    climbFraction: fraction,
    ceilingFt: pos,
    ceilingRocFpm: pos,
    takeoffRunFt: pos,
    liftoffKcas: pos,
    climbKcas: pos,
    rocFpm: pos,
    turnG: pos,
    friction: pos,
    gearDrag: z.number().nonnegative(),
    htVolume: pos,
    vtVolume: pos,
    rootRadiusFt: pos,
    tipRadiusFt: pos,
    htAspectRatio: pos,
    vtAspectRatio: pos,
  })
  .refine(
    (p) =>
      p.tipRadiusFt < p.rootRadiusFt &&
      p.liftoffKcas > p.stallKcas &&
      p.climbKcas > p.stallKcas
  );
export const aircraft = choices.array().nonempty().parse(profiles);
type Aircraft = z.infer<typeof choices>;

// Every run starts with an isolated graph and selects a single weight method.
// This is a calculation test. It does not mount screens or read saved projects.
export function solve(p: Aircraft, method: MethodName) {
  const { get, set } = createStore();
  set(A.aircraftTypeAtom, "GA_Single");
  set(A.aspectRatioAtom, p.aspectRatio);
  set(A.taperRatioAtom, p.taper);
  set(A.cd0Atom, p.cd0);
  set(A.clMaxAtom, p.clMax);
  set(A.takeoffGearDragAtom, p.gearDrag);
  set(A.oswaldEfficiencyAtom, raymerOswaldEfficiency(p.aspectRatio));
  const loads = calculateMtowSizing({
    aircraft_type: get(A.aircraftTypeAtom),
    pax: p.passengers,
    crew: p.crew,
    altitude: p.altitudeFt,
    range: p.rangeKm,
    propellerEfficiency: p.cruiseEfficiency,
    aspectRatio: p.aspectRatio,
    ldMax: get(A.ldMaxAtom),
    xAxisLimits: [3000, 6000],
    yAxisLimits: [3000, 6000], // chart request from useMtowSheet
  });
  const weight = pos.parse(
    solvedMethods(loads).find((m) => m.name === method)?.weight
  );
  const key = method.toLowerCase();
  set(A.mtowLbAtom, weight);
  set(A.wingLoadingOverrideAtom, p.wingLoadingPsf);
  const wing = get(resolvedPlanformAtom);
  if (!wing || wing.root === null)
    throw Error("The wing planform is unresolved");
  const lengthEstimateM = pos.parse(get(A.fuselageLengthMAtom));
  if (p.chosenLengthM !== undefined)
    set(A.fuselageLengthOverrideMAtom, p.chosenLengthM);
  if (p.outsideWidthFt !== undefined)
    set(layoutInputsAtom, { wFuselageFt: p.outsideWidthFt });
  const form: Record<keyof FormValues, number> = {
    altitude: p.altitudeFt,
    serviceCeiling: p.ceilingFt,
    clMax: p.clMax,
    stallSpeed: p.stallKcas,
    vmax: p.vmaxKt,
    takeoffRun: p.takeoffRunFt,
    rateOfClimb: p.rocFpm,
    ceilingRoc: p.ceilingRocFpm,
    cd0: p.cd0,
    aspectRatio: p.aspectRatio,
    oswaldEfficiency: get(A.oswaldEfficiencyAtom),
    inducedDragFactor: get(A.inducedDragFactorAtom),
    ldMax: get(A.ldMaxAtom),
    propEfficiencyCruise: p.cruiseEfficiency,
    propEfficiencyClimb: p.climbEfficiency,
    propEfficiencyTakeoff: p.takeoffEfficiency,
    clTakeoff: get(A.takeoffLiftCoefficientAtom),
    takeoffSpeed: p.liftoffKcas,
    takeoffGearDrag: p.gearDrag,
    rollingFriction: p.friction,
    designWeight: weight,
    taxiFraction: p.taxiFraction,
    climbFraction: p.climbFraction,
    cruiseFraction: fraction.parse(loads.cruiseFraction),
    cruiseSpeed: p.cruiseKtas,
    wingLoading: get(A.wingLoadingAtom),
    powerLoading: p.powerLoadingLbHp,
    engineCount: 1,
  };
  const sref = calculateSref(
    toSrefRequest(
      Object.fromEntries(
        Object.entries(form).map(([k, v]) => [k, String(v)])
      ) as FormValues
    )
  );
  const mission = {
    mtowLb: weight,
    cd0: p.cd0,
    aspectRatio: p.aspectRatio,
    rollingFriction: p.friction,
    liftoffSpeedKnots: p.liftoffKcas,
    cdTakeoff: get(A.cdTakeoffAtom),
    clTakeoff: form.clTakeoff,
    groundRunFt: p.takeoffRunFt,
    altitudeFt: p.altitudeFt,
    turnLoadFactor: p.turnG,
    specificEnergyFps: 0,
    rateOfClimbFpm: p.rocFpm,
    climbSpeedKnots: p.climbKcas,
    cruiseSpeedKnots: p.cruiseKtas,
    serviceCeilingFt: p.ceilingFt,
    desiredWingLoading: form.wingLoading,
    propEfficiencyAltitude: p.cruiseEfficiency,
    stallSpeedKcas: p.stallKcas,
  };
  const curves = missionCurves(mission, deriveMission(mission));
  if (!curves.some((r) => r.wingLoading === form.wingLoading))
    throw new Error(
      "The chosen wing loading must be a tabulated mission point for direct comparison."
    );
  // The design-point power is a target. No engine is selected, so only
  // compare required power, never the verdict on installed power.
  const verdict = missionVerdict(
    curves,
    form.wingLoading,
    sref.sizing.power_required_hp
  );
  const tailInputs = {
    wingArea: wing.area,
    span: wing.span,
    meanChord: wing.mean,
    rootRadius: p.rootRadiusFt * M_PER_FT,
    tipRadius: p.tipRadiusFt * M_PER_FT,
    htVolume: p.htVolume,
    vtVolume: p.vtVolume,
    htAspectRatio: p.htAspectRatio,
    vtAspectRatio: p.vtAspectRatio,
  };
  const tail = combinedTailSizing(tailInputs);
  // Run the same solver with the chord used in Gudmundsson (2013), p. 515.
  // Integrate c² exactly across a straight taper using Simpson's rule.
  // Keep this comparison separate from the chord the app actually carries.
  const tip = wing.root * get(A.taperRatioAtom);
  const midpoint = (wing.root + tip) / 2;
  const mgc = (wing.root ** 2 + 4 * midpoint ** 2 + tip ** 2) / (6 * wing.mean);
  const bookTail = combinedTailSizing({ ...tailInputs, meanChord: mgc });
  return {
    method,
    mtowLb: weight,
    emptyFraction: fraction.parse(loads.emptyWeightFraction?.[key]),
    fuelFraction: fraction.parse(loads.fuelFraction?.[key]),
    cruiseFraction: form.cruiseFraction,
    wingAreaFt2: sref.sizing.wing_area_ft2,
    sizingPowerHp: sref.sizing.power_required_hp,
    spanFt: wing.span / M_PER_FT,
    rootFt: wing.root / M_PER_FT,
    referenceChordFt: wing.mean / M_PER_FT,
    missionRequiredHp: pos.parse(verdict.bhpRequired),
    turnTW: pos.parse(
      verdict.rows.find((row) => row.key === "turn")?.thrustToWeight
    ),
    raymerLengthM: lengthEstimateM,
    lengthM: get(A.fuselageLengthMAtom),
    outsideWidthFt: get(layoutInputsAtom).wFuselageFt ?? null,
    tailArmFt: tail.arm / M_PER_FT,
    gudmundssonArmFt: bookTail.arm / M_PER_FT,
    htAreaFt2: pos.parse(tail.horizontal?.area) * FT2_PER_M2,
    vtAreaFt2: pos.parse(tail.vertical?.area) * FT2_PER_M2,
  };
}
