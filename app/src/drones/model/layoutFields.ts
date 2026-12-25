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
