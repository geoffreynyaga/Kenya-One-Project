import type { TailSizingInputs } from "../tailSizing";

// Gudmundsson (2013), Example 11-9, p. 515. The problem states V_VT = 0.04,
// but the numerical solution substitutes 0.02 throughout. Use the latter
// to reproduce the published solution. All dimensions are in feet.
export const EXAMPLE_11_9: TailSizingInputs = {
  wingArea: 130,
  meanChord: 2.956,
  span: 45.6,
  htVolume: 0.75,
  vtVolume: 0.02,
  rootRadius: 1.25,
  tipRadius: 0.15,
  htAspectRatio: 4,
  vtAspectRatio: 2,
};
