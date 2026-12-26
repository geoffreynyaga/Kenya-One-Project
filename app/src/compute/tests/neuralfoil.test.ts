import { describe, expect, it, vi } from "vitest";
import { localCalculationClient as client } from "../../api/localCalculationClient";
import { sectionAnalysisSchema } from "../../api/neuralfoil";
import reference from "./neuralfoilReference.json";

const input = {
  designation: "2412",
  reynolds: 500_000,
  mach: 0.05,
  nCrit: 9,
  alphaDeg: 4,
};

describe("NeuralFoil 0.4.3 small, through the offline client", () => {
  it("reproduces six Python outputs at 180 conditions without a network request", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    try {
      // NeuralFoil 0.4.3 small, regenerated with neuralfoilReference.py.
      // This checks implementation parity, not accuracy against wind-tunnel data.
      expect(reference).toHaveLength(180);
      for (const row of reference) {
        const [designation, reynolds, mach, alphaDeg, ...expected] = row as [
          string,
          number,
          number,
          number,
          ...number[],
        ];
        const [p] = await client.sectionAnalysis({
          designation,
          reynolds,
          mach,
          alphaDeg,
          nCrit: 9,
        });
        const values = [
          p.cl,
          p.cd,
          p.cm,
          p.confidence,
          p.upperTransition,
          p.lowerTransition,
        ];
        values.forEach((value, i) =>
          expect(value, row.slice(0, 4).join("/")).toBeCloseTo(expected[i], 9)
        );
      }
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
  it("sweeps the requested interval with the same endpoint predictions as individual calls", async () => {
    const points = await client.sectionAnalysis({ ...input, endDeg: 9.3 });
    expect(points).toHaveLength(41);
    expect(points[0]).toEqual((await client.sectionAnalysis(input))[0]);
    expect(points.at(-1)).toEqual(
      (await client.sectionAnalysis({ ...input, alphaDeg: 9.3 }))[0]
    );
  });
  it.each([
    { designation: "" },
    { designation: "4410X" },
    { reynolds: 0 },
    { nCrit: -1 },
    { alphaDeg: -41 },
    { mach: 0.71 },
    { endDeg: 4 },
    { endDeg: NaN },
  ])("rejects invalid or unsupported requests %j", async (change) => {
    await expect(
      client.sectionAnalysis({ ...input, ...change })
    ).rejects.toThrow();
  });
  it("distinguishes zero, blank and non-decimal entries", () => {
    for (const key of Object.keys(input)) {
      expect(
        sectionAnalysisSchema.safeParse({ ...input, [key]: "  " }).success
      ).toBe(false);
    }
    expect(
      sectionAnalysisSchema.safeParse({ ...input, mach: "0x0" }).success
    ).toBe(false);
    expect(
      sectionAnalysisSchema.parse({ ...input, mach: " 0 ", alphaDeg: "0" })
    ).toMatchObject({ mach: 0, alphaDeg: 0 });
  });
});
