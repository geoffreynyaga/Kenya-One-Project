import {
  combinedTailSizing,
  isShortCoupled,
  sadraeyTailArm,
  surfaceFor,
} from "../tailSizing";
import { EXAMPLE_11_9 } from "./tailExample";

describe("Gudmundsson, Example 11-9 (p. 515)", () => {
  const { wingArea } = EXAMPLE_11_9;
  const taper = 0.5;
  const { span, chord } = surfaceFor(wingArea, 16);
  const root = (2 * chord) / (1 + taper);
  const meanChord = ((2 / 3) * root * (1 + taper + taper ** 2)) / (1 + taper);
  const inputs = { ...EXAMPLE_11_9, span, meanChord };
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
