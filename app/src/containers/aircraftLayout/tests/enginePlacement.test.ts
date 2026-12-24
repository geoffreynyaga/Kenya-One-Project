import * as T from "three";
import { describe, expect, test } from "vitest";
import {
  estimateEngineEnvelope,
  estimatedFirewallX,
  lookupEngineMetadata,
  recommendedEnginePlacement,
} from "../enginePlacement";
import { buildAircraft, disposeTree } from "../meshes";
import { checks, type SceneData } from "../model";

describe("Raymer Ch. 10 statistical engine envelopes", () => {
  test("estimates opposed piston length, height, and width from Table 10.4", () => {
    const meta = lookupEngineMetadata("IO-540-D", 260);
    expect(meta.engineType).toBe("piston");
    expect(meta.cylinders).toBe(6);
    const est = estimateEngineEnvelope(meta)!;
    // Raymer Table 10.4: L = 0.32 * 260^0.424 ft ≈ 3.38 ft ≈ 1.03 m
    expect(est.lengthM).toBeCloseTo(0.32 * 260 ** 0.424 * 0.3048, 3);
    expect(est.widthM).toBeGreaterThan(0.79);
    expect(est.widthM).toBeLessThan(0.86);
    expect(est.heightM).toBeGreaterThan(0.54);
    expect(est.heightM).toBeLessThan(0.65);
    expect(est.inRange).toBe(true);
  });

  test("estimates cylindrical turboprop envelope from Table 10.4", () => {
    const meta = lookupEngineMetadata("PT6A-34", 750);
    expect(meta.engineType).toBe("turboprop");
    const est = estimateEngineEnvelope(meta)!;
    expect(est.cylindrical).toBe(true);
    expect(est.lengthM).toBeCloseTo(0.35 * 750 ** 0.373 * 0.3048, 3);
    expect(est.widthM).toBeCloseTo(0.8 * 750 ** 0.12 * 0.3048, 3);
    expect(est.heightM).toBeCloseTo(est.widthM, 6);
  });

  test("estimates nonafterburning turbofan envelope from Eqs. 10.5-10.6", () => {
    const meta = lookupEngineMetadata("FJ44-4A", 0);
    expect(meta.engineType).toBe("turbofan");
    expect(meta.thrustLbf).toBe(3600);
    const est = estimateEngineEnvelope(meta)!;
    expect(est.cylindrical).toBe(true);
    expect(est.lengthM).toBeGreaterThan(1.0);
    expect(est.widthM).toBeGreaterThan(0.5);
  });
});

describe("Sadraey Table 8.8 engine placement rules", () => {
  test.each([
    ["GA_Single", "piston", 1, null, "nose-buried"],
    ["Agricultural", "piston", 1, null, "nose-buried"],
    ["GA_Twin", "piston", 2, null, "wing-pod"],
    ["Twin_Turboprop", "turboprop", 2, null, "wing-pod"],
    ["Jet_Transport", "turbofan", 2, 18000, "rear-fuselage-pod"],
    ["Jet_Transport", "turbofan", 2, 120000, "under-wing-pod"],
    ["Flying_Boat", "piston", 1, null, "over-fuselage-pod"],
    ["Flying_Boat", "turboprop", 2, null, "over-wing-pod"],
    ["SailPlane_Powered", "piston", 1, null, "over-fuselage-pod"],
    ["Jet_Fighter", "turbofan", 1, null, "rear-buried"],
    ["Military_cargo_or_bomber", "turboprop", 2, null, "wing-pod"],
    ["Military_cargo_or_bomber", "turbofan", 2, null, "under-wing-pod"],
  ] as const)(
    "%s + %s (n=%i) recommends %s",
    (type, engineType, count, mtow, expected) => {
      const rec = recommendedEnginePlacement(type, engineType, count, mtow);
      expect(rec.mount).toBe(expected);
      expect(rec.citation).toContain("Table 8.8");
    }
  );
});

describe("layout placement and clearance checks", () => {
  test("flags oversized nose engine, firewall seat overlap, and FAR 23.925 ground clearance", () => {
    const scene: SceneData = {
      finish: "aluminium",
      body: { length: 6.0, width: 0.7, depth: 0.7 },
      engines: [
        {
          at: [0, 0, 0],
          size: [1.1, 0.85, 0.9],
          kind: "piston",
          mount: "nose-buried",
          firewallX: estimatedFirewallX(0, 1.1),
        },
      ],
      prop: { diameter: 1.8, hub: 0.24, blades: 2 },
      people: [
        { at: [1.5, -0.1, 0], height: 0.9, pilot: true, name: "Pilot 1", row: 0 },
      ],
      gear: {
        nose: 1.4,
        main: 2.8,
        axle: -0.8,
        mainLeg: 0.5,
        noseLeg: 0.4,
        track: 2.0,
        width: 0.15,
        diameter: 0.4,
      },
    };
    const warnings = checks(scene, "GA_Single");
    expect(warnings).toContainEqual(expect.stringContaining("exceeds the fuselage"));
    expect(warnings).toContainEqual(expect.stringContaining("firewall overlaps"));
    expect(warnings).toContainEqual(expect.stringContaining("7 in"));
  });

  test("builds finite 3D meshes for turboprop nose and twin under-wing turbofans", () => {
    const turboprop: SceneData = {
      finish: "aluminium",
      body: { length: 9.5, width: 1.4, depth: 1.5 },
      engines: [
        {
          at: [0, 0, 0],
          size: [1.26, 0.54, 0.54],
          kind: "turboprop",
          mount: "nose-buried",
          firewallX: 1.64,
        },
      ],
      prop: { diameter: 2.3, hub: 0.32, blades: 5 },
    };
    const jet: SceneData = {
      finish: "carbon",
      body: { length: 14, width: 1.8, depth: 1.9 },
      wing: {
        x: 5,
        y: -0.4,
        reach: 7,
        root: 2.2,
        taper: 0.4,
        ratio: 0.12,
        sweep: 15,
        incidence: 1,
        twist: 0,
        dihedral: 3,
      },
      engines: [
        {
          at: [5.2, -1.0, -2.5],
          size: [1.5, 0.72, 0.72],
          kind: "turbofan",
          mount: "under-wing-pod",
        },
        {
          at: [5.2, -1.0, 2.5],
          size: [1.5, 0.72, 0.72],
          kind: "turbofan",
          mount: "under-wing-pod",
        },
      ],
    };
    for (const scene of [turboprop, jet]) {
      for (const skin of ["solid", "transparent", "open"] as const) {
        const model = buildAircraft(scene, skin, true, null);
        model.traverse((o) => {
          if (o instanceof T.Mesh) {
            expect(
              o.geometry.attributes.position.array.every(Number.isFinite)
            ).toBe(true);
          }
        });
        disposeTree(model);
      }
    }
  });
});
