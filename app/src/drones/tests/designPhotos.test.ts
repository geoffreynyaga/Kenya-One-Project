import { existsSync } from "node:fs";
import { resolve } from "node:path";

import { COMMERCIAL_AIRCRAFT } from "../model/commercialAircraft";
import { DESIGNS } from "../model/designs";
import { AIRFRAMES } from "../model/referenceAirframes";

const PUBLIC = resolve(__dirname, "../../../public");

test.each(DESIGNS.filter(({ photo }) => photo))(
  "$id has its photo served",
  ({ photo }) => {
    expect(existsSync(`${PUBLIC}${photo}`)).toBe(true);
  }
);

test("a photo comes with the page it was taken from", () => {
  for (const { id, photo } of [...COMMERCIAL_AIRCRAFT, ...AIRFRAMES])
    expect(Boolean(photo)).toBe(existsSync(`${PUBLIC}/drones/aircraft/${id}.webp`));
});
