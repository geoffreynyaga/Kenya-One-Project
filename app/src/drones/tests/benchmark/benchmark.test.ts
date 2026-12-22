import { badge, compare, report, type Flight } from "./benchmark";
import FLIGHTS from "./flights.json";

// Run `vitest run src/drones/tests/benchmark -u` to accept new deltas.
test("the deltas from real aircraft match the recorded report", async () => {
  const comparisons = (FLIGHTS as Flight[]).map(compare);
  await expect(report(comparisons)).toMatchFileSnapshot("./benchmark.md");
  await expect(badge()).toMatchFileSnapshot("./badge.json");
});
