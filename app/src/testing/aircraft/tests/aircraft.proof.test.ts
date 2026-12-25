import { appendFileSync } from "node:fs";
import { METHODS } from "../../../containers/InitialSizing/methods";
import { aircraft, solve } from "./aircraft";

// Each method solves its own mass balance. A spread between methods is
// informative, while a broken balance or an overwritten choice is an error.
describe.each(aircraft)("$name", (p) => {
  const summary = process.env.GITHUB_STEP_SUMMARY;
  beforeAll(() => {
    if (summary)
      appendFileSync(
        summary,
        [
          "### " + p.name,
          "",
          "Only the takeoff weight method varies. Raymer’s length correlation is applied to each weight.",
          "The two tail arms use different reference chords for tapered wings.",
          "",
          "| Weight method | Weight (lb) | Estimated length (m) | Chosen length (m) | Outside width (ft) | Arm with average chord (ft) | Arm with Gudmundsson MGC (ft) |",
          "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
          "",
        ].join("\n")
      );
  });
  afterAll(() => {
    if (summary) appendFileSync(summary, "\n");
  });
  test.each(METHODS)(
    "$name takeoff weight through mission, layout and tail sizing",
    ({ name }) => {
      const r = solve(p, name);
      const area = r.mtowLb / p.wingLoadingPsf;
      const span = Math.sqrt(area * p.aspectRatio);
      // Raymer, Aircraft Design, 6th ed., Table 6.3, p. 157. All four
      // weight methods feed the same GA single-engine length correlation.
      const lengthM = 4.37 * r.mtowLb ** 0.23 * 0.3048;
      // Gudmundsson (2013), Example 3-1, p. 64. Compare at the chosen
      // wing loading, independently of the application's sweep construction.
      const q =
        0.5 *
        0.002378 *
        (1 - 0.0000068756 * p.altitudeFt) ** 4.2561 *
        (1.688 * p.cruiseKtas) ** 2;
      const e = 1.78 * (1 - 0.045 * p.aspectRatio ** 0.68) - 0.64;
      const induced =
        (p.turnG ** 2 * p.wingLoadingPsf) / (Math.PI * p.aspectRatio * e * q);
      const turn = (q * p.cd0) / p.wingLoadingPsf + induced;

      // Example 11-9, p. 515 uses the tapered wing's MGC. The app currently
      // carries S/b. Report the difference separately from Eq. (11-56).
      const root = (2 * area) / (span * (1 + p.taper));
      const mgc =
        ((2 / 3) * root * (1 + p.taper + p.taper ** 2)) / (1 + p.taper);
      const armAt = (chord: number) =>
        Math.sqrt(
          (2 * area * (p.htVolume * chord + p.vtVolume * span)) /
            (Math.PI * (p.rootRadiusFt + p.tipRadiusFt))
        );
      if (summary) {
        const row = [
          name,
          r.mtowLb.toFixed(1),
          r.raymerLengthM.toFixed(3),
          p.chosenLengthM === undefined ? "—" : r.lengthM.toFixed(3),
          r.outsideWidthFt ?? "Unresolved",
          r.tailArmFt.toFixed(3),
          r.gudmundssonArmFt.toFixed(3),
        ];
        appendFileSync(summary, "| " + row.join(" | ") + " |\n");
      }

      expect(r.wingAreaFt2, "wing area").toBeCloseTo(area, 9);
      expect(r.spanFt, "span").toBeCloseTo(span, 9);
      expect(r.rootFt, "root chord").toBeCloseTo(root, 9);
      expect(r.raymerLengthM, "Raymer length estimate").toBeCloseTo(lengthM, 9);
      expect(r.lengthM, "carried length").toBeCloseTo(
        p.chosenLengthM ?? lengthM,
        9
      );
      expect(r.outsideWidthFt).toBe(p.outsideWidthFt ?? null);
      // The mission sheet uses 3.142 for pi. Bound only that term's discrepancy.
      expect(Math.abs(r.turnTW - turn), "level turn T/W").toBeLessThanOrEqual(
        Math.abs(induced * (Math.PI / 3.142 - 1)) + 1e-12
      );
      // The app converts through 10.76391 ft²/m². Allow for its last digit.
      expect(r.tailArmFt, "combined tail arm (ft)").toBeCloseTo(
        armAt(area / span),
        5
      );
      expect(r.gudmundssonArmFt, "Example 11-9 arm (ft)").toBeCloseTo(
        armAt(mgc),
        5
      );
    }
  );
});
