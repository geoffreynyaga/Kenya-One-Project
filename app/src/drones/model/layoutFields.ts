import type { ChoiceField } from "./fields";

export const LAYOUT: ChoiceField = {
  id: "layout",
  kind: "choice",
  label: "Aircraft layout",
  step: "layout",
  hint: "Which lifting surfaces the aircraft has and how they are arranged. Dimensions come later.",
  options: [
    {
      value: "flying-wing",
      label: "Flying wing",
      note: "One wing, no separate tail",
    },
    {
      value: "canard",
      label: "Canard",
      note: "Small wing ahead of the main wing",
    },
    {
      value: "bwb",
      label: "Blended wing body",
      note: "Wide centre section that also lifts",
    },
    {
      value: "conventional",
      label: "Conventional",
      note: "Main wing, body and aft tail",
    },
  ],
};

/** What the airframe is made of, as plain words. No result depends on it. */
export const MATERIAL_ID = "material";

/** Needed only when the aircraft launches vertically. */
export const LIFT: ChoiceField = {
  id: "lift",
  kind: "choice",
  label: "Vertical lift arrangement",
  step: "layout",
  hint: "What holds the aircraft up before the wing does. VTOL alone does not say this, and each arrangement passes through a different transition to cruise.",
  options: [
    {
      value: "separate",
      label: "Separate lift rotors",
      note: "Lift rotors stop in cruise",
    },
    {
      value: "tilt",
      label: "Tilting front rotors",
      note: "The front pair lifts, then tilts to push. The rear pair only lifts",
    },
    {
      value: "tail-sitter",
      label: "Tail-sitter",
      note: "The whole aircraft pitches over",
    },
  ],
};

/** Needed only when four motors lift the aircraft. */
export const LIFT_LAYOUT: ChoiceField = {
  id: "liftLayout",
  kind: "choice",
  label: "Lift motor layout",
  step: "layout",
  fallback: "h",
  hint: "How the four lift motors are spaced, seen from above. X puts them at the corners of a square, so they are as far apart side to side as front to rear. H lets the two distances differ, and is usually longer front to rear. The booms run straight front to rear in both. This sets the spacing only, not which way each propeller turns.",
  options: [
    {
      value: "x",
      label: "X layout",
      note: "Motors at the corners of a square",
    },
    {
      value: "h",
      label: "H layout",
      note: "Motors at the corners of a rectangle, longer front to rear",
    },
  ],
};
