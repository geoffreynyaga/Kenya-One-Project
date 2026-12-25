import { hoverRotors } from "../model/hover";
import { QUAD } from "./hoverRotors";

// Gudmundsson, General Aviation Aircraft Design, Example 14-15: 1633 lbf on a
// 76 inch propeller at sea level draws air through the disc at 104.4 ft/s.
test("the speed through the disc matches the published example", () => {
  const pounds = 1633 * 4;
  const parts = QUAD.map((part) => ({ ...part, propDiameterMm: 76 * 25.4 }));
  const [{ discMps }] = hoverRotors(
    parts,
    [0.15, 0, 0],
    pounds * 0.45359237,
    1.2256
  )!;
  expect(discMps / 0.3048).toBeCloseTo(104.4, 0);
});
