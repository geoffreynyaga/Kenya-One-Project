import { thrustFromPower } from "../domain/propeller";
import { pistonPowerFactor } from "../domain/missionUtils";
import { z } from "zod";
import {
  densityAt,
  GRAVITY_FPS2_PUBLISHED,
  GRAVITY_MPS2,
  HP_TO_FT_LB_PER_S,
  KG_PER_LB,
  KNOT_TO_FPS,
  SECONDS_PER_HOUR,
  SEA_LEVEL_DENSITY_SLUG_FT3,
} from "../domain/constants";

const positive = z.number().positive(),
  nonnegative = z.number().nonnegative();
const efficiency = positive.max(1);
const rad = Math.PI / 180;

// Gudmundsson (2013), Ch. 7, pp. 188–195. UK fuel flow in lb/h,
// thrust in lbf or brake power in hp. SI flow in mg/s per N or W.
export function convertSfc(
  value: number,
  kind: "turbofan" | "piston",
  to: "SI" | "UK"
) {
  const factor =
    kind === "turbofan"
      ? 1e6 / (SECONDS_PER_HOUR * GRAVITY_MPS2)
      : (KG_PER_LB * 1e6) / (SECONDS_PER_HOUR * 746);
  return positive.parse(value) * (to === "SI" ? factor : 1 / factor);
}

export function hotDayPower(
  ratedHp: number,
  altitudeFt: number,
  deltaF: number
) {
  const sigma =
    densityAt(z.number().max(36089).parse(altitudeFt)) /
    SEA_LEVEL_DENSITY_SLUG_FT3;
  const isaR = 518.67 * sigma ** (1 / 4.2561);
  const temperatureRatio = isaR / positive.parse(isaR + deltaF);
  const standardHp = positive.parse(ratedHp) * pistonPowerFactor(sigma);
  return {
    standardHp,
    temperatureHp: standardHp * Math.sqrt(temperatureRatio),
    densityHp: Math.max(
      0,
      ratedHp * pistonPowerFactor(sigma * temperatureRatio)
    ),
  };
}

export function motorSizing(
  shaftW: number,
  motorEfficiency: number,
  volts: number,
  capacityAh: number
) {
  const inputW = positive.parse(shaftW) / efficiency.parse(motorEfficiency);
  const amps = inputW / positive.parse(volts);
  return {
    inputW,
    amps,
    hours: positive.parse(capacityAh) / amps,
    resistanceOhms: volts / amps,
  };
}
// Ch. 7, Examples 7-5 to 7-7. Heat rate and air properties in SI.
export function coolingAir(
  heatW: number,
  cpJkgK: number,
  riseK: number,
  densityKgM3: number,
  exitMps: number
) {
  const kgS =
    positive.parse(heatW) / (positive.parse(cpJkgK) * positive.parse(riseK));
  return {
    kgS,
    exitAreaM2: kgS / (positive.parse(densityKgM3) * positive.parse(exitMps)),
  };
}
export function reductionDrive(
  engineRpm: number,
  bhp: number,
  ratio: number,
  gearEfficiency: number
) {
  return {
    rpm: positive.parse(engineRpm) / positive.parse(ratio),
    shaftHp: positive.parse(bhp) * efficiency.parse(gearEfficiency),
  };
}

// Ch. 14, pp. 612–615. Helix angle is measured from the axis.
// Geometric pitch angle is measured from the plane of rotation.
// Advance per revolution corrected for the propeller efficiency.
export function fixedPitchInches(ktas: number, rpm: number, eta: number) {
  return (
    (positive.parse(ktas) * KNOT_TO_FPS * 12 * 60) /
    (positive.parse(rpm) * efficiency.parse(eta))
  );
}

export function woodenDiameterInches(
  hp: number,
  rpm: number,
  ktas: number,
  blades: 2 | 3 | 4
) {
  const k = { 2: 53.5, 3: 75.8, 4: 111 }[blades];
  return (
    10000 *
    (positive.parse(hp) /
      (k * positive.parse(rpm) ** 2 * positive.parse(ktas))) **
      0.25
  );
}

export function propellerKinematics(
  diameterFt: number,
  rpm: number,
  ktas: number,
  pitchFt: number,
  radiusFraction: number
) {
  const n = positive.parse(rpm) / 60,
    d = positive.parse(diameterFt);
  const speed = nonnegative.parse(ktas) * KNOT_TO_FPS;
  const rotation = Math.PI * n * d;
  const radius = efficiency.parse(radiusFraction);
  return {
    advanceRatio: speed / (n * d),
    pitchDeg: Math.atan2(positive.parse(pitchFt), Math.PI * d * radius) / rad,
    helixDeg: Math.atan2(rotation * radius, speed) / rad,
    rotationFps: rotation,
    tipFps: Math.hypot(rotation, speed),
  };
}
// Eq. 14-24, integrate c/D times x^3 exactly on each linear chord segment.
export function activityFactor(
  diameter: number,
  stations: { fraction: number; chord: number }[]
) {
  const d = positive.parse(diameter);
  const rows = z
    .array(
      z.object({ fraction: z.number().min(0.15).max(1), chord: nonnegative })
    )
    .min(2)
    .refine(
      (rows) =>
        rows[0].fraction === 0.15 &&
        rows.at(-1)?.fraction === 1 &&
        rows.every((p, i) => !i || p.fraction > rows[i - 1].fraction)
    )
    .parse(stations);
  let integral = 0;
  for (let i = 1; i < rows.length; i++) {
    const x = rows[i - 1].fraction,
      y = rows[i].fraction;
    const m = (rows[i].chord - rows[i - 1].chord) / (y - x);
    integral +=
      ((rows[i - 1].chord - m * x) * (y ** 4 - x ** 4)) / 4 +
      (m * (y ** 5 - x ** 5)) / 5;
  }
  return (100000 * integral) / (16 * d);
}
export function propellerCoefficients(
  powerHp: number,
  rho: number,
  rpm: number,
  diameterFt: number
) {
  const cp =
    (positive.parse(powerHp) * HP_TO_FT_LB_PER_S) /
    (positive.parse(rho) *
      (positive.parse(rpm) / 60) ** 3 *
      positive.parse(diameterFt) ** 5);
  return { cp, cq: cp / (2 * Math.PI) };
}
export function propellerInertiaSlugFt2(weightLb: number, diameterFt: number) {
  return (
    (positive.parse(weightLb) * (positive.parse(diameterFt) / 2) ** 2) /
    (3 * GRAVITY_FPS2_PUBLISHED)
  );
}

// The caller supplies the manufacturer's efficiency map. Never extrapolate
// through a missing advance-ratio or power-coefficient interval.
export function chartThrust(
  hp: number,
  rho: number,
  rpm: number,
  diameterFt: number,
  speedKtas: number,
  chart: (j: number, cp: number) => number | null
) {
  const { cp } = propellerCoefficients(hp, rho, rpm, diameterFt);
  const j = (positive.parse(speedKtas) * KNOT_TO_FPS * 60) / (rpm * diameterFt);
  const eta = chart(j, cp);
  return eta === null
    ? null
    : thrustFromPower(hp, efficiency.parse(eta), speedKtas);
}

const propSchema = z
  .object({
    blades: positive.int(),
    rpm: positive,
    diameterFt: positive,
    hubDiameterFt: nonnegative,
    speedKtas: positive,
    rho: positive,
    elements: positive.int().max(10000),
    zeroLiftDeg: z.number(),
    rootPitchDeg: z.number(),
    tipPitchDeg: z.number(),
    rootChordFt: positive,
    tipChordFt: positive,
  })
  .refine((x) => x.hubDiameterFt < x.diameterFt);
export type PropellerGeometry = z.input<typeof propSchema>;
export type BladePolar = (alphaDeg: number) => { cl: number; cd: number };

// Gudmundsson (2013), pp. 643–654. Axial inflow, no swirl or tip losses.
// Resolve each annulus against Eq. 14-76 with its local nonlinear polar.
export function bladeElements(
  request: PropellerGeometry,
  polar: BladePolar,
  inflow: "none" | "momentum" | number
) {
  const x = propSchema.parse(request);
  const omega = (2 * Math.PI * x.rpm) / 60,
    v = x.speedKtas * KNOT_TO_FPS;
  const dr = (x.diameterFt - x.hubDiameterFt) / (2 * x.elements);
  const rows = Array.from({ length: x.elements }, (_, i) => {
    const f = (i + 0.5) / x.elements;
    const radiusFt = x.hubDiameterFt / 2 + dr * (i + 0.5);
    const chord = x.rootChordFt + (x.tipChordFt - x.rootChordFt) * f;
    const pitch = x.rootPitchDeg + (x.tipPitchDeg - x.rootPitchDeg) * f;
    const u = omega * radiusFt,
      phi = Math.atan2(v, u);
    function section(w: number) {
      const speed = Math.hypot(v + w, u);
      const angle = phi + Math.atan2(w, speed);
      const alphaDeg = pitch - angle / rad + x.zeroLiftDeg;
      const { cl, cd } = polar(alphaDeg);
      if (!Number.isFinite(cl) || !Number.isFinite(cd) || cd < 0)
        throw new RangeError("Invalid blade polar.");
      const residual =
        (8 * Math.PI * radiusFt * w) / (x.blades * chord) -
        (speed / (v + w)) * (cl * u - cd * (v + w));
      return { speed, angle, cl, cd, alphaDeg, residual };
    }
    let w = typeof inflow === "number" ? nonnegative.parse(inflow) : 0;
    if (inflow === "momentum") {
      // Bracket the propulsive branch. A windmilling element needs a different model.
      let lo = 0,
        hi = Math.hypot(v, u);
      if (section(lo).residual > 0 || section(hi).residual < 0)
        throw new RangeError(
          "No propulsive inflow root for element " + (i + 1)
        );
      for (let n = 0; n < 60; n++) {
        const mid = (lo + hi) / 2;
        if (section(mid).residual < 0) lo = mid;
        else hi = mid;
      }
      w = (lo + hi) / 2;
    }
    const { cl, cd, angle, alphaDeg, residual } = section(w);
    if (inflow === "momentum" && Math.abs(residual) > 1e-6)
      throw new Error("Blade inflow did not converge.");
    // Examples 14-18–20 retain the uninduced dynamic pressure in the force table.
    // Induction changes the section polar and force directions.
    const scale = 0.5 * x.rho * (u * u + v * v) * chord * dr * x.blades;
    const thrustLb = scale * (cl * Math.cos(angle) - cd * Math.sin(angle));
    const torqueFtLb =
      scale * radiusFt * (cl * Math.sin(angle) + cd * Math.cos(angle));
    return {
      radiusFt,
      inducedFps: w,
      alphaDeg,
      thrustLb,
      torqueFtLb,
      powerHp: (omega * torqueFtLb) / HP_TO_FT_LB_PER_S,
    };
  });
  return {
    rows,
    thrustLb: rows.reduce((s, r) => s + r.thrustLb, 0),
    torqueFtLb: rows.reduce((s, r) => s + r.torqueFtLb, 0),
    powerHp: rows.reduce((s, r) => s + r.powerHp, 0),
    meanInflowFps: rows.reduce((s, r) => s + r.inducedFps, 0) / rows.length,
  };
}

// Gudmundsson (2013), Example 7-6. Pressure loss and cooling flow are
// installation data. Assume an adiabatic exit at ambient pressure.
const ductSchema = z.object({
  ambientPsf: positive,
  temperatureR: positive,
  speedFps: positive,
  recovery: efficiency,
  pressureDropPsf: nonnegative,
  heatRiseR: positive,
  flowLbS: positive,
});
export function pistonCoolingDuct(request: z.input<typeof ductSchema>) {
  const x = ductSchema.parse(request);
  const gas = 1716,
    gamma = 1.4,
    exponent = (gamma - 1) / gamma;
  const rho = x.ambientPsf / (gas * x.temperatureR);
  const upstream = x.ambientPsf + (x.recovery * rho * x.speedFps ** 2) / 2;
  const downstream = upstream - x.pressureDropPsf;
  if (downstream <= x.ambientPsf) return null;
  const hotR =
    x.temperatureR * (upstream / x.ambientPsf) ** exponent + x.heatRiseR;
  const exitR = hotR * (x.ambientPsf / downstream) ** exponent;
  const exitFps = Math.sqrt((2 * gas * (hotR - exitR)) / exponent);
  const mass = x.flowLbS / GRAVITY_FPS2_PUBLISHED;
  return {
    inletFt2: mass / (rho * x.speedFps),
    exitFt2: (mass * gas * exitR) / (x.ambientPsf * exitFps),
    exitFps,
  };
}
