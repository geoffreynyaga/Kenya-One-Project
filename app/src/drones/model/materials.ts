/** Which covering an airframe or a tube is drawn with. */
export type Covering =
  "carbon" | "aramid" | "glass" | "foam" | "wood" | "metal" | "paint";

/** What an airframe can be made of. A study may name anything else as well. */
export const MATERIALS = [
  "carbon fibre",
  "fibreglass",
  "Kevlar",
  "composite",
  "EPO foam",
  "EPP foam",
  "balsa and plywood",
  "aluminium",
];

/** Foam comes first, since a foam airframe with carbon tubes shows its foam. */
const COVERINGS: [Covering, RegExp][] = [
  ["foam", /foam|EPO|EPP|EPS|XPS|depron|styrene/i],
  ["aramid", /kevlar|aramid/i],
  ["carbon", /carbon|CFRP/i],
  ["glass", /glass|GRP|GFRP/i],
  ["wood", /wood|balsa|birch|spruce/i],
  ["metal", /alumin|metal/i],
];

/** The covering that a material named in plain words would show. */
export const coveringOf = (material = ""): Covering =>
  COVERINGS.find(([, names]) => names.test(material))?.[0] ?? "paint";
