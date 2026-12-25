import { EXAMPLE_11_9 } from "./tests/tailExample";
import {
  RAYMER_ARM_FRACTIONS,
  TAIL_VOLUMES,
  armFraction,
  combinedTailSizing,
  horizontalTailSizing,
  raymerTailArm,
  verticalTailSizing,
  wettedAreaAt,
  wettedAreaCurve,
} from "./tailSizing";

describe("the single-surface methods", () => {
  it("Method 1 sizes for the horizontal tail alone", () => {
    const result = horizontalTailSizing(EXAMPLE_11_9);

    // Eq. (11-40) with the vertical tail's contribution dropped, so a shorter
    // arm than Method 3 asks for: sqrt(2 x 0.75 x 130 x 2.956 / (pi x 1.4)).
    expect(result.arm).toBeCloseTo(11.448, 3);
    expect(result.arm).toBeLessThan(combinedTailSizing(EXAMPLE_11_9).arm);
    expect(result.vertical).toBeNull();
    // Eq. (11-41) has to invert the volume definition it came from.
    const volume =
      (result.arm * result.horizontal!.area) /
      (EXAMPLE_11_9.meanChord * EXAMPLE_11_9.wingArea);
    expect(volume).toBeCloseTo(EXAMPLE_11_9.htVolume, 6);
  });

  it("Method 2 sizes for the vertical tail alone", () => {
    const result = verticalTailSizing(EXAMPLE_11_9);

    expect(result.horizontal).toBeNull();
    const volume =
      (result.arm * result.vertical!.area) /
      (EXAMPLE_11_9.span * EXAMPLE_11_9.wingArea);
    expect(volume).toBeCloseTo(EXAMPLE_11_9.vtVolume, 6);
  });
});

describe("the arm each method picks is the one that minimises wetted area", () => {
  it.each([
    ["ht", horizontalTailSizing],
    ["vt", verticalTailSizing],
    ["both", combinedTailSizing],
  ] as const)("%s", (surfaces, size) => {
    const { arm } = size(EXAMPLE_11_9);
    const at = wettedAreaAt(EXAMPLE_11_9, arm, surfaces).wettedArea;

    // Either side of it costs more area. That is the whole claim of §11.5.
    expect(wettedAreaAt(EXAMPLE_11_9, arm * 0.9, surfaces).wettedArea).toBeGreaterThan(at);
    expect(wettedAreaAt(EXAMPLE_11_9, arm * 1.1, surfaces).wettedArea).toBeGreaterThan(at);
  });
});

describe("the curve behind Fig. 11-59", () => {
  it("has its minimum at the arm the method returns", () => {
    const curve = wettedAreaCurve(EXAMPLE_11_9, "both", 2, 16, 400);
    const lowest = curve.reduce((best, point) =>
      point.wettedArea < best.wettedArea ? point : best
    );

    expect(lowest.arm).toBeCloseTo(combinedTailSizing(EXAMPLE_11_9).arm, 1);
  });

  it("splits the wetted area into the cone and both tail faces", () => {
    const [point] = wettedAreaCurve(EXAMPLE_11_9, "both", 8, 8, 1);

    expect(point.coneArea).toBeCloseTo(Math.PI * 1.4 * 8, 6);
    expect(point.wettedArea).toBeCloseTo(
      point.coneArea + 2 * point.htArea + 2 * point.vtArea,
      6
    );
  });
});

describe("Raymer's fraction of the fuselage length", () => {
  it("puts a nose-propeller tail at 60% of it", () => {
    const { arm } = raymerTailArm(9.1, armFraction("frontProp")!);

    expect(arm).toBeCloseTo(5.46, 2);
  });

  it("keeps the range for the spread Raymer quotes", () => {
    const { low, high } = raymerTailArm(9.1, armFraction("wingEngines")!);

    expect(low).toBeCloseTo(4.55, 2);
    expect(high).toBeCloseTo(5.005, 3);
  });

  it("shortens the arm as the engines move aft", () => {
    const order = ["sailplane", "frontProp", "wingEngines", "aftEngines"];
    const arms = order.map(
      (key) => raymerTailArm(9.1, armFraction(key)!).arm
    );

    expect(arms).toEqual([...arms].sort((a, b) => b - a));
  });

  it("offers a fraction for every case Raymer names", () => {
    expect(RAYMER_ARM_FRACTIONS.map((entry) => entry.key)).toEqual([
      "frontProp",
      "wingEngines",
      "aftEngines",
      "sailplane",
      "canard",
    ]);
  });
});

describe("Table 11-4 tail volumes", () => {
  it("covers the same classes Raymer's fuselage lengths do", () => {
    expect(TAIL_VOLUMES.GA_Single).toEqual({ ht: 0.7, vt: 0.04 });
    expect(TAIL_VOLUMES.Jet_Transport).toEqual({ ht: 1.0, vt: 0.09 });
    expect(Object.keys(TAIL_VOLUMES)).toHaveLength(13);
  });
});
