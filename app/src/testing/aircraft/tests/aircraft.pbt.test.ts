import * as fc from "fast-check";
import { METHODS } from "../../../containers/InitialSizing/methods";
import {
  BAGGAGE_PER_PASSENGER_LB,
  CREW_WEIGHT_LB,
  PASSENGER_WEIGHT_LB,
} from "../../../domain/constants";
import { aircraft, solve } from "./aircraft";

// Bounds describe the two synthetic profiles' test domain, not limits on
// user aircraft. Generate choices only, so shrinking reruns every stage.
const designs = fc
  .record({
    base: fc.constantFrom(...aircraft),
    method: fc.constantFrom(...METHODS.map((m) => m.name)),
    passengers: fc.integer({ min: 1, max: 4 }),
    rangeKm: fc.integer({ min: 420, max: 1550 }),
    aspectTenths: fc.integer({ min: 65, max: 100 }),
    taperPercent: fc.integer({ min: 40, max: 100 }),
  })
  .map(({ base, method, passengers, rangeKm, aspectTenths, taperPercent }) => ({
    method,
    profile: {
      ...base,
      passengers,
      rangeKm,
      aspectRatio: aspectTenths / 10,
      taper: taperPercent / 100,
    },
  }));

const options = {
  numRuns: 200,
  ...(process.env.FC_SEED ? { seed: Number(process.env.FC_SEED) } : {}),
  ...(process.env.FC_PATH ? { path: process.env.FC_PATH } : {}),
};

test("mass, planform and both tail volumes close for the selected method", () => {
  fc.assert(
    fc.property(designs, ({ profile: p, method }) => {
      const r = solve(p, method);
      const load =
        p.passengers * (PASSENGER_WEIGHT_LB + BAGGAGE_PER_PASSENGER_LB) +
        p.crew * CREW_WEIGHT_LB;
      expect(
        r.mtowLb * (1 - r.emptyFraction - r.fuelFraction),
        "useful load (lb)"
      ).toBeCloseTo(load, 6);
      expect(r.sizingPowerHp * p.powerLoadingLbHp, "power loading").toBeCloseTo(
        r.mtowLb,
        6
      );
      expect(
        (r.spanFt * r.rootFt * (1 + p.taper)) / 2,
        "trapezoidal area"
      ).toBeCloseTo(r.wingAreaFt2, 8);
      // For a linear taper the area-weighted chord is at least S/b.
      // Both conventions coincide for a rectangular wing.
      if (p.taper === 1) {
        expect(r.gudmundssonArmFt).toBeCloseTo(r.tailArmFt, 9);
      } else {
        expect(r.gudmundssonArmFt).toBeGreaterThan(r.tailArmFt);
      }
      // Recover the input volumes from the final surfaces, Gudmundsson
      // Eqs. (11-33) and (11-34), using the chord carried by this design.
      expect(
        (r.tailArmFt * r.htAreaFt2) / (r.wingAreaFt2 * r.referenceChordFt),
        "horizontal volume"
      ).toBeCloseTo(p.htVolume, 8);
      expect(
        (r.tailArmFt * r.vtAreaFt2) / (r.wingAreaFt2 * r.spanFt),
        "vertical volume"
      ).toBeCloseTo(p.vtVolume, 8);
    }),
    options
  );
});

test("resizing for another passenger changes estimates and preserves explicit dimensions", () => {
  fc.assert(
    fc.property(designs, ({ profile: p, method }) => {
      const a = solve(p, method);
      const b = solve({ ...p, passengers: p.passengers + 1 }, method);
      expect(b.mtowLb).toBeGreaterThan(a.mtowLb);
      expect(b.raymerLengthM).toBeGreaterThan(a.raymerLengthM);
      expect(b.lengthM).toBe(p.chosenLengthM ?? b.raymerLengthM);
      expect(b.outsideWidthFt).toBe(p.outsideWidthFt ?? null);
      // At fixed wing loading and flight conditions, the required power
      // and wing area scale with weight, even if the binding phase changes.
      const ratio = b.mtowLb / a.mtowLb;
      expect(b.wingAreaFt2 / a.wingAreaFt2).toBeCloseTo(ratio, 9);
      expect(b.missionRequiredHp / a.missionRequiredHp).toBeCloseTo(ratio, 9);
      expect(b.tailArmFt).toBeGreaterThan(a.tailArmFt);
    }),
    options
  );
});
