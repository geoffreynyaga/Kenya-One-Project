import { calculateMtowSizing } from "../../compute/mtowSizing";
import { solvedMethods } from "../../containers/InitialSizing/methods";
import {
  deriveMission,
  missionCurves,
  missionVerdict,
  type MissionInputs,
} from "../../containers/performanceConstraints/missionCompute";
import {
  deriveVn,
  vnEnvelope,
  type VnInputs,
} from "../../containers/vn/vnCompute";

/** The light twin shown on the landing page. No project reads any of this. */
const MISSION: MissionInputs = {
  mtowLb: 5850,
  cd0: 0.02522,
  aspectRatio: 7.8,
  rollingFriction: 0.04,
  liftoffSpeedKnots: 67.1,
  cdTakeoff: 0.1496,
  clTakeoff: 1.487,
  groundRunFt: 900,
  altitudeFt: 10000,
  turnLoadFactor: 1.4,
  specificEnergyFps: 0,
  rateOfClimbFpm: 1500,
  climbSpeedKnots: 75.2,
  cruiseSpeedKnots: 140,
  serviceCeilingFt: 25000,
  desiredWingLoading: 22.69,
  propEfficiencyAltitude: 0.75,
  stallSpeedKcas: 61,
};

const LOADS: VnInputs = {
  mtowLb: MISSION.mtowLb,
  wingAreaM2: 23.95,
  seaLevelDensity: 0.002378,
  clMax: 1.8,
  negativeClMax: -1.5,
  stallSpeedKcas: MISSION.stallSpeedKcas,
  cruiseSpeedKcas: MISSION.cruiseSpeedKnots,
  limitLoadFactor: 3.8,
  gearLoadFactor: 3,
};

const SPAN_EFFICIENCY = 0.75553;

export const TWIN_MISSION = {
  passengers: 4,
  crew: 2,
  rangeKm: 1200,
  altitudeFt: MISSION.altitudeFt,
  aspectRatio: MISSION.aspectRatio,
  propellerEfficiency: 0.78,
};

export function twinWeight() {
  const data = calculateMtowSizing({
    aircraft_type: "GA_Twin",
    pax: TWIN_MISSION.passengers,
    crew: TWIN_MISSION.crew,
    range: TWIN_MISSION.rangeKm,
    altitude: TWIN_MISSION.altitudeFt,
    aspectRatio: TWIN_MISSION.aspectRatio,
    propellerEfficiency: TWIN_MISSION.propellerEfficiency,
    ldMax:
      Math.sqrt(
        (Math.PI * MISSION.aspectRatio * SPAN_EFFICIENCY) / MISSION.cd0
      ) / 2,
    xAxisLimits: [3000, 8000],
  });
  return { methods: solvedMethods(data), guesses: data.wtoGuess ?? [] };
}

export function twinPower() {
  const [raymer] = twinWeight().methods;
  const mission = { ...MISSION, mtowLb: raymer.weight };
  const curves = missionCurves(mission, deriveMission(mission));
  const { rows } = missionVerdict(curves, MISSION.desiredWingLoading, 0);
  const needed = Object.fromEntries(
    rows.map(({ key, bhpSeaLevel }) => [key, bhpSeaLevel])
  );
  return { curves, needed, wingLoading: MISSION.desiredWingLoading };
}

export function twinEnvelope() {
  const derived = deriveVn(LOADS);
  return { inputs: LOADS, derived, points: vnEnvelope(LOADS, derived) };
}
