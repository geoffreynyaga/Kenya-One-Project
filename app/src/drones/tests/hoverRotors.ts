import type { Part } from "../model/equipment";

export const rotor = (id: string, x: number, y: number) =>
  ({ id, kind: "lift", point: [x, y, 0], propDiameterMm: 400 }) as Part;
export const QUAD = [
  rotor("a", -0.25, -0.5),
  rotor("b", 0.55, -0.5),
  rotor("c", -0.25, 0.5),
  rotor("d", 0.55, 0.5),
];
