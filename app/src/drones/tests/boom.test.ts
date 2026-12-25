import { boomLoad, readBoom } from "../model/boom";
import type { Part } from "../model/equipment";
import { writeChoices } from "../model/fields";
import type { RotorArm } from "../model/hover";
import {
  bendingMpa,
  endLoad,
  stiffnessNm2,
  TUBE_MATERIALS,
  tubeKg,
} from "../model/tube";
import { testStudy } from "./renderDrones";

const [carbon, aluminium] = TUBE_MATERIALS;

// Keane et al., Small Unmanned Fixed-wing Aircraft Design, section 14.2: a
// 25 mm tube with a 20 mm hole carries 4 g on 15 kg, spread over 3 m.
test("the tube matches the published wing spar", () => {
  const spar = { outerMm: 25, wallMm: 2.5, material: carbon };
  const load = 196.2;
  expect(bendingMpa(spar, (load * 1.5 ** 2) / 2)).toBeCloseTo(243.7, 0);
  expect((load * 1.5 ** 4) / (8 * stiffnessNm2(spar))).toBeCloseTo(0.1567, 3);
});

// Table 15.1 of the same book weighs both of these tubes.
test.each([
  [21.8, 19, 0.95, 0.147],
  [31.3, 28.5, 1.4, 0.306],
])(
  "a %s/%s mm carbon tube weighs what was measured",
  (outerMm, inside, lengthM, kg) => {
    const tube = { outerMm, wallMm: (outerMm - inside) / 2, material: carbon };
    expect(Math.abs(tubeKg(tube, lengthM) / kg - 1)).toBeLessThan(0.1);
  }
);

test("a wider tube of the same mass moves less", () => {
  const thick = { outerMm: 20, wallMm: 2, material: aluminium };
  const wide = { outerMm: 38, wallMm: 1, material: aluminium };
  expect(tubeKg(wide, 1)).toBeLessThan(1.05 * tubeKg(thick, 1));
  expect(endLoad(wide, 40, 0.3).movesMm).toBeLessThan(
    endLoad(thick, 40, 0.3).movesMm / 3
  );
});

test("the motor that bends its boom the most sets the load", () => {
  const at = (id: string, x: number, y: number) =>
    ({ id, kind: "lift", benchKg: 1.5, point: [x, y, 0] }) as Part;
  const parts = [
    at("lift0", -0.25, -0.5),
    at("lift1", 0.55, -0.5),
    at("lift2", -0.25, 0.5),
    at("lift3", 0.55, 0.5),
  ];
  const arms = [0.25, 0.3].map(
    (armM, i) => ({ id: `lift${i}`, armM }) as RotorArm
  );
  const tube = { outerMm: 25, wallMm: 1.4, material: carbon };
  const load = boomLoad(tube, arms, parts);
  expect(load.momentNm).toBeCloseTo(1.5 * 9.80665 * 0.3, 2);
  const [front, ...others] = parts;
  const uneven = boomLoad(tube, arms, [{ ...front, benchKg: 4 }, ...others]);
  expect(uneven.momentNm).toBeCloseTo(4 * 9.80665 * 0.25, 2);
  expect(load.kg).toBeCloseTo(tubeKg(tube, 1.6), 10);
});

test("an unsettled or impossible tube gives no size", () => {
  const { draft } = testStudy({
    boomMaterial: "carbon",
    boomOuter: "22",
    boomWall: "1.4",
  });
  expect(readBoom(draft).status).toBe("ok");
  expect(readBoom({ ...draft, provisional: ["boomWall"] }).status).toBe("open");
  expect(readBoom(writeChoices(draft, { boomWall: "" })).status).toBe("open");
  expect(readBoom(writeChoices(draft, { boomWall: "12" })).status).toBe(
    "invalid"
  );
});
