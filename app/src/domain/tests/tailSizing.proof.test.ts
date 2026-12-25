import { twinBoomSizing } from "../tailSizing";
import {
  pitchingMoment,
  longitudinalTrim,
  neutralPointMac,
  targetTailVolume,
} from "../longitudinal";
import {
  combinedTailSizing,
  horizontalTailSizing,
  verticalTailSizing,
  wettedAreaAt,
  wettedAreaCurve,
  surfaceFor,
  isShortCoupled,
  sadraeyTailArm,
} from "../tailSizing";
import { EXAMPLE_11_9 } from "./tailExample";

describe("Gudmundsson, Examples 11-5 and 11-6 (pp. 507–508)", () => {
  // Only the horizontal surface contributes. Its aspect ratio affects
  // span and chord, neither of which enters the wetted area.
  const inputs = {
    ...EXAMPLE_11_9,
    wingArea: 110,
    meanChord: 3.5,
    rootRadius: 2,
    tipRadius: 0.3,
  };
  it("Example 11-5 finds the minimum in Figure 11-59", () => {
    const best = horizontalTailSizing(inputs);
    expect(best.arm).toBeCloseTo(8.94, 2);
    expect(best.wettedArea).toBeCloseTo(129.2, 1);
    const curve = wettedAreaCurve(inputs, "ht", 4, 14, 101);
    const minimum = curve.reduce((a, b) =>
      a.wettedArea < b.wettedArea ? a : b
    );
    expect(Math.abs(minimum.arm - best.arm)).toBeLessThan(0.05);
    expect(minimum.wettedArea).toBeCloseTo(129.2, 1);
  });
  it("Example 11-6 traces the six minima in Figure 11-60", () => {
    const labels = [105.5, 115.6, 124.8, 133.5, 141.6, 149.2];
    labels.forEach((area, i) => {
      const wing = { ...inputs, htVolume: (5 + i) / 10 };
      const best = horizontalTailSizing(wing);
      // The figure labels sampled points to a tenth of a square foot.
      expect(Math.abs(best.wettedArea - area)).toBeLessThan(0.1);
      for (const offset of [-0.1, 0.1]) {
        expect(
          wettedAreaAt(wing, best.arm + offset, "ht").wettedArea
        ).toBeGreaterThan(best.wettedArea);
      }
    });
  });
});

describe("Gudmundsson, Examples 11-7 through 11-9 (pp. 509–516)", () => {
  const { wingArea } = EXAMPLE_11_9;
  const taper = 0.5;
  const { span, chord } = surfaceFor(wingArea, 16);
  const root = (2 * chord) / (1 + taper);
  const meanChord = ((2 / 3) * root * (1 + taper + taper ** 2)) / (1 + taper);
  const inputs = { ...EXAMPLE_11_9, span, meanChord };
  const ht = horizontalTailSizing(inputs);
  it("Example 11-7 sizes the horizontal tail from the wing geometry", () => {
    expect(chord).toBeCloseTo(2.85, 2);
    expect(root * taper).toBeCloseTo(1.9, 2);
    expect(ht.arm).toBeCloseTo(11.45, 2);
    expect(ht.wettedArea).toBeCloseTo(100.7, 1);
    // The solution rounds the chord and arm before computing area.
    const printed = wettedAreaAt(
      { ...inputs, meanChord: Number(meanChord.toFixed(3)) },
      Number(ht.arm.toFixed(2)),
      "ht"
    );
    expect(printed.htArea).toBeCloseTo(25.17, 2);
    expect(surfaceFor(printed.htArea, inputs.htAspectRatio).span).toBeCloseTo(
      10.03,
      2
    );
    expect(Math.abs(ht.horizontal!.area - printed.htArea)).toBeLessThan(0.01);
    expect(ht.horizontal!.span ** 2 / ht.horizontal!.area).toBeCloseTo(
      inputs.htAspectRatio,
      10
    );
    expect(ht.horizontal!.chord).toBeCloseTo(2.51, 2);
  });
  it("Example 11-8 sizes the fin at the longer of the two optimum arms", () => {
    const vt = verticalTailSizing(inputs);
    expect(vt.arm).toBeCloseTo(7.34, 2);
    const arm = Math.max(ht.arm, vt.arm);
    const fin = surfaceFor(
      wettedAreaAt(inputs, arm, "vt").vtArea,
      inputs.vtAspectRatio
    );
    const printed = wettedAreaAt(
      { ...inputs, span: Number(span.toFixed(1)) },
      Number(arm.toFixed(2)),
      "vt"
    );
    expect(printed.vtArea).toBeCloseTo(10.35, 2);
    expect(Math.abs(fin.area - printed.vtArea)).toBeLessThan(0.01);
    expect(fin.span).toBeCloseTo(4.55, 2);
    expect(fin.chord).toBeCloseTo(2.28, 2);
  });

  describe("Method 3, both surfaces — Example 11-9", () => {
    const result = combinedTailSizing(inputs);

    it("recovers the reference wing before sizing the tail", () => {
      expect(span).toBeCloseTo(45.6, 1);
      expect(root).toBeCloseTo(3.8, 2);
      expect(meanChord).toBeCloseTo(2.956, 3);
    });

    it("finds the tail arm the book finds", () => {
      expect(result.arm).toBeCloseTo(13.6, 2);
    });

    it("sizes the horizontal tail", () => {
      expect(result.horizontal!.area).toBeCloseTo(21.19, 2);
    });

    it("sizes the vertical tail, span and chord", () => {
      expect(result.vertical!.area).toBeCloseTo(8.72, 2);
      expect(result.vertical!.span).toBeCloseTo(4.18, 2);
      expect(result.vertical!.chord).toBeCloseTo(2.09, 2);
    });

    /*
     * The book prints b_HT = 9.74 ft and c_HT = 2.44 ft, but sqrt(4 x 21.19) is
     * 9.21, and 9.74 x 2.44 is 23.8 ft² against the 21.19 ft² it just derived.
     * The two printed numbers agree with each other and with nothing else, so
     * the slip is in the square root. The vertical tail on the same page comes
     * out right, which is what makes it a slip rather than a different area.
     */
    it("takes the HT span from the area, not from the book's arithmetic", () => {
      expect(result.horizontal!.span).toBeCloseTo(9.21, 2);
      expect(result.horizontal!.chord).toBeCloseTo(2.3, 2);
      expect(result.horizontal!.span).not.toBeCloseTo(9.74, 1);

      // Whatever the span, it has to multiply back to the area.
      expect(result.horizontal!.span * result.horizontal!.chord).toBeCloseTo(
        result.horizontal!.area,
        6
      );
    });
  });
});

/*
 * Sadraey works the same trade as Gudmundsson — least wetted area aft — but
 * models the aft fuselage as a cone of length equal to the arm, and leaves the
 * fin out. Checked against his two worked examples, §6.6 and §6.10.
 */
describe("Sadraey's optimum tail arm, Eq. (6.47)", () => {
  const at = (
    wingArea: number,
    meanChord: number,
    htVolume: number,
    diameter: number,
    kc: number
  ) =>
    sadraeyTailArm(
      { ...EXAMPLE_11_9, wingArea, meanChord, htVolume },
      diameter,
      kc
    ).arm;

  it("matches Example 6.1, a twin-seat GA aeroplane", () => {
    // S = 10 m², c = 1 m, V_H = 0.6, D_f = 1.17 m, K_c = 1.4.
    expect(at(10, 1, 0.6, 1.17, 1.4)).toBeCloseTo(3.577, 3);
  });

  it("matches Example 6.2, the two-seat motor glider of §6.10", () => {
    // S = 18 m², c = 0.8 m, V_H = 0.6, D_f = 1.1 m, K_c = 1.2.
    const arm = at(18, 0.8, 0.6, 1.1, 1.2);
    expect(arm).toBeCloseTo(3.795, 3);
    // The tailplane that arm requires, Eq. (6.24).
    expect((0.6 * 18 * 0.8) / arm).toBeCloseTo(2.277, 3);
  });

  it("scales with K_c and nothing else", () => {
    const bare = at(18, 0.8, 0.6, 1.1, 1);
    expect(at(18, 0.8, 0.6, 1.1, 1.4)).toBeCloseTo(bare * 1.4, 6);
  });

  it("calls a tail short-coupled under three mean chords", () => {
    expect(isShortCoupled(4.0, 1.475)).toBe(true);
    expect(isShortCoupled(4.5, 1.475)).toBe(false);
  });
});

it("Examples 11-1/2 transfer NACA 4412 moments and trim the SR22", () => {
  expect(
    pitchingMoment(
      0,
      0,
      [0.40575, 0.11885, 0.00028215, -0.00017205],
      [-0.10076, 0.001121, 0.00025507, -0.000012469]
    )
  ).toBeCloseTo(-0.2022, 4);
  const trim = longitudinalTrim({
    weightLb: 3400,
    areaFt2: 144.9,
    chordFt: 3.78,
    qPsf: 109.8,
    thrustZFt: -0.5,
    normalThrustLb: 50,
    thrustXFt: 13.06,
    thrustAngleRad: 0,
    drag: [0.02541, 0.0863, 0.000175],
    lift: [0.2, 4.8, 0.355],
    moment: [0, -0.72, -0.923],
  });
  // Solve the given matrix without rounding its right-hand side (printed alpha 0.002409).
  expect(trim?.alphaRad).toBeCloseTo(0.002394, 6);
  expect(trim?.elevatorRad).toBeCloseTo(0.006225, 6);
  expect(trim?.thrustLb).toBeCloseTo(407.58, 2);
});
it("Examples 11-3/4 include fuselage destabilization and estimate tail volume", () => {
  const x = {
    wingSlope: 5.299,
    tailSlope: 4.516,
    aspectRatio: 10.21,
    acMac: 0.25,
    tailEfficiency: 1.05,
    volume: 0.6782,
  };
  expect(neutralPointMac({ ...x, fuselageCmAlpha: 0 })).toBeCloseTo(0.6564, 4);
  expect(neutralPointMac({ ...x, fuselageCmAlpha: 1 })).toBeCloseTo(0.4677, 4);
  expect(targetTailVolume(0.5)).toBeCloseTo(0.575, 3);
});
it("Example 11-10 minimises wetted area with two booms", () => {
  const twin = twinBoomSizing(EXAMPLE_11_9);
  expect(twin.arm).toBeCloseTo(9.61691, 5);
  expect(twin.coneArea).toBeCloseTo(twin.wettedArea / 2, 10);
});
