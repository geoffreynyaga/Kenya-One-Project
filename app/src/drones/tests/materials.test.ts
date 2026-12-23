import { expect, it } from "vitest";

import { DESIGNS } from "../model/designs";
import { MATERIAL_ID } from "../model/layoutFields";
import { coveringOf, MATERIALS } from "../model/materials";
import { TUBE_MATERIALS } from "../model/tube";
import { patternMetres, solidSkin } from "../ui/sceneStudio";

it("gives every material on the list its own covering", () => {
  expect(MATERIALS.map(coveringOf)).toEqual([
    "carbon",
    "glass",
    "aramid",
    "paint",
    "foam",
    "foam",
    "wood",
    "metal",
  ]);
});

it("reads materials written in other ways", () => {
  expect(coveringOf("Fiberglass")).toBe("glass");
  expect(coveringOf("glass fibre sandwich")).toBe("glass");
  expect(coveringOf("EPO foam and carbon fibre")).toBe("foam");
  expect(coveringOf()).toBe("paint");
});

it("draws carbon and aluminium tubes differently", () => {
  const colours = TUBE_MATERIALS.map(({ id }) => solidSkin(id).color.getHex());
  expect(new Set(colours).size).toBe(TUBE_MATERIALS.length);
});

it("draws each covering in its own colour and at a real size", () => {
  const named = MATERIALS.filter((name) => name !== "EPP foam");
  const colours = named.map((name) => solidSkin(name).color.getHex());
  expect(new Set(colours).size).toBe(named.length);
  for (const name of MATERIALS) expect(patternMetres(name)).toBeGreaterThan(0);
});

it("knows the material of every existing design that names one", () => {
  for (const { choices } of DESIGNS) {
    const material = choices[MATERIAL_ID];
    if (material && material !== "composite")
      expect(coveringOf(material), material).not.toBe("paint");
  }
});
