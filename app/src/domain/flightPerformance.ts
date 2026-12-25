import { solvePowerLimitedSpeedRange } from "./levelFlight";
import { z } from "zod";
import {
  densityAt,
  FT_PER_NM,
  FT_PER_STATUTE_MILE,
  GRAVITY_FPS2_PUBLISHED,
  KNOT_TO_FPS,
  M_PER_FT,
  SEA_LEVEL_DENSITY_SLUG_FT3 as rho0,
  SPEED_OF_SOUND_MPS,
} from "./constants";

const positive = z.number().positive();
const altitude = z.number().max(11000 / M_PER_FT);

// Gudmundsson (2013), Ch. 16, Examples 16-3/4. ISA troposphere.
export function humidDensitySlugFt3(
  oatC: number,
  relativeHumidity: number,
  dryDensity = (rho0 * 288.15) / (273.15 + oatC)
) {
  const x =
    0.003878 *
    Math.exp(0.0656 * z.number().gt(-273.15).parse(oatC)) *
    z.number().min(0).max(1).parse(relativeHumidity);
  return (positive.parse(dryDensity) * (1 + x)) / (1 + 1.609 * x);
}

export function equivalentSpeedKeas(casKt: number, altitudeFt: number) {
  const a0 = SPEED_OF_SOUND_MPS / M_PER_FT;
  const sigma = densityAt(altitude.parse(altitudeFt)) / rho0;
  const pressureRatio = sigma ** (5.2561 / 4.2561);
  const impactRatio = Math.expm1(
    3.5 *
      Math.log1p(
        0.2 * ((z.number().nonnegative().parse(casKt) * KNOT_TO_FPS) / a0) ** 2
      )
  );
  const mach = Math.sqrt(
    5 * Math.expm1(Math.log1p(impactRatio / pressureRatio) / 3.5)
  );
  if (mach >= 1) throw new RangeError("Subsonic airspeed required.");
  return (a0 * mach * Math.sqrt(pressureRatio)) / KNOT_TO_FPS;
}

const schedule = z
  .array(z.object({ altitudeFt: z.number(), rocFpm: z.number() }))
  .min(2)
  .refine(
    (rows) => rows.every((r, i) => !i || r.altitudeFt > rows[i - 1].altitudeFt),
    "Altitudes must increase."
  );

// Ch. 18, pp. 837–839. Integrate each linear segment, including flat segments.
export function climbMinutes(points: z.input<typeof schedule>) {
  const rows = schedule.parse(points);
  let average = 0,
    logarithmic = 0;
  for (let i = 1; i < rows.length; i++) {
    const a = positive.parse(rows[i - 1].rocFpm),
      b = positive.parse(rows[i].rocFpm);
    const dh = rows[i].altitudeFt - rows[i - 1].altitudeFt;
    average += (2 * dh) / (a + b);
    logarithmic += a === b ? dh / a : (dh * Math.log1p((b - a) / a)) / (b - a);
  }
  return { average, logarithmic };
}

export function ceilings(points: z.input<typeof schedule>) {
  const rows = schedule.parse(points);
  function crossing(target: number) {
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1],
        b = rows[i];
      if (a.rocFpm === target) return a.altitudeFt;
      if (a.rocFpm > target && b.rocFpm <= target)
        return (
          a.altitudeFt +
          ((b.altitudeFt - a.altitudeFt) * (a.rocFpm - target)) /
            (a.rocFpm - b.rocFpm)
        );
    }
    return null;
  }
  return { absoluteFt: crossing(0), serviceFt: crossing(100) };
}

// Ch. 19, Example 19-11. Burn is cumulative and power is net propulsive power.
const cruiseSchedule = z
  .object({
    initialLb: positive,
    wingAreaFt2: positive,
    cdMin: positive,
    inducedDragFactor: positive,
    clMax: positive,
    points: z
      .array(
        z.object({
          altitudeFt: altitude,
          burnLb: z.number().nonnegative(),
          powerFtLbS: positive,
        })
      )
      .min(1),
  })
  .refine((x) =>
    x.points.every(
      (p, i) =>
        p.burnLb < x.initialLb &&
        (!i ||
          (p.altitudeFt > x.points[i - 1].altitudeFt &&
            p.burnLb >= x.points[i - 1].burnLb))
    )
  );
export function cruiseSpeedSchedule(request: z.input<typeof cruiseSchedule>) {
  const x = cruiseSchedule.parse(request);
  return x.points.map((p) => {
    const rho = densityAt(p.altitudeFt);
    const weightLb = x.initialLb - p.burnLb;
    const stall =
      Math.sqrt((2 * weightLb) / (rho * x.wingAreaFt2 * x.clMax)) / KNOT_TO_FPS;
    const envelope = solvePowerLimitedSpeedRange(
      { ...x, weightLb },
      rho,
      p.powerFtLbS,
      stall
    );
    return {
      altitudeFt: p.altitudeFt,
      weightLb,
      maxKtas: envelope.holdsHeight ? envelope.maxKtas : null,
    };
  });
}
export function levelTurn(speedKtas: number, loadFactor: number) {
  const v = positive.parse(speedKtas) * KNOT_TO_FPS;
  const n = z.number().gt(1).parse(loadFactor);
  const radiusFt = (v * v) / (GRAVITY_FPS2_PUBLISHED * Math.sqrt(n * n - 1));
  return {
    bankDeg: (Math.acos(1 / n) * 180) / Math.PI,
    radiusFt,
    seconds: (2 * Math.PI * radiusFt) / v,
  };
}
export function passengerMilesPerLb(passengers: number, nmPerLb: number) {
  return (
    (z.number().int().nonnegative().parse(passengers) *
      positive.parse(nmPerLb) *
      FT_PER_NM) /
    FT_PER_STATUTE_MILE
  );
}
