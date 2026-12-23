/**
 * Bodies of real aircraft as cross-sections, for drawing a body like one of
 * them. Sizes are outside sizes in metres. The cross-sections use the format of
 * the cross-sections entry, in shares of the body size, so they fit any size.
 */
export interface Fuselage {
  /** The existing design it belongs to. */
  id: string;
  widthM: number;
  heightM: number;
  /** Published for the body alone, where the overall length differs. */
  lengthM?: number;
  /**
   * What the sizes rest on. "published" is width and height, "height" is the
   * height alone, "top view" is scaled off a picture from straight above, and
   * "pictures" is judged by eye from pictures at an angle.
   */
  basis: "published" | "height" | "top view" | "pictures";
  /** How the sizes were read, in one sentence. */
  note: string;
  sections: string;
}

// Behind a short body with tail booms, a slim boom carries the tail instead.
const MUGIN_POD =
  "0 20 18 100 -12; 2 44 40 90 -10; 6 68 64 70 -7; 12 88 86 58 -3; 20 100 100 52 0; 46 100 100 52 0; 54 84 82 56 4; 60 52 52 70 10; 64 20 20 100 16; 100 14 14 100 16";
const EGG_POD =
  "0 14 14 100 -14; 3 42 40 90 -10; 8 66 64 75 -6; 16 88 88 62 -2; 26 100 100 56 0; 44 100 100 56 0; 54 80 80 60 5; 60 48 48 75 12; 64 18 18 100 18; 100 12 12 100 18";
const LONG_TAPER =
  "0 12 12 100 -12; 3 42 38 85 -9; 8 68 64 68 -6; 16 90 88 55 -2; 26 100 100 48 0; 48 100 100 48 0; 62 80 78 52 6; 78 54 50 60 14; 90 38 36 75 18; 100 28 28 100 20";
const TUBE_TAIL =
  "0 58 50 45 -6; 4 74 66 40 -5; 12 92 88 36 -2; 24 100 100 34 0; 44 100 96 36 2; 54 70 66 48 8; 60 24 26 100 14; 100 18 20 100 14";

const BY_EYE = "Judged by eye against its published length.";

export const FUSELAGES: Fuselage[] = [
  {
    id: "decode1",
    widthM: 0.15,
    heightM: 0.2,
    basis: "published",
    note: "Width and height are published. The outline is from a picture in flight.",
    sections:
      "0 40 40 100 -4; 2 66 66 80 -3; 6 90 90 55 -1; 11 100 100 42 0; 52 100 100 42 0; 60 72 70 50 6; 66 38 32 80 12; 100 34 28 100 12",
  },
  {
    id: "decode2",
    widthM: 0.25,
    heightM: 0.225,
    basis: "published",
    note: "Width and height are published. The outline is taken to be that of Decode-1.",
    sections:
      "0 40 40 100 -4; 2 66 66 80 -3; 6 90 90 55 -1; 11 100 100 42 0; 52 100 100 42 0; 60 72 70 50 6; 66 26 30 80 12; 100 22 26 100 12",
  },
  {
    id: "spotter",
    widthM: 0.125,
    heightM: 0.125,
    basis: "published",
    note: "Width and height are published for each of its two engine bodies, of which one is drawn. The outline is from a picture in flight.",
    sections:
      "0 56 56 90 0; 5 78 78 80 0; 14 96 96 72 0; 22 100 100 70 0; 48 100 100 70 0; 58 74 74 80 6; 66 34 34 100 12; 100 28 28 100 12",
  },
  {
    id: "mugin-ev350",
    widthM: 0.235,
    heightM: 0.265,
    basis: "pictures",
    note: "The body of the Mugin EV460 scaled by span.",
    sections: MUGIN_POD,
  },
  {
    id: "mugin-ev460",
    widthM: 0.305,
    heightM: 0.341,
    basis: "published",
    note: "The inside is published as 295 mm wide and 331 mm high. A 5 mm wall is added all round.",
    sections: MUGIN_POD,
  },
  {
    id: "mugin-gv293",
    widthM: 0.22,
    heightM: 0.25,
    basis: "pictures",
    note: BY_EYE,
    sections: MUGIN_POD,
  },
  {
    id: "mugin-gv360",
    widthM: 0.24,
    heightM: 0.27,
    basis: "pictures",
    note: BY_EYE,
    sections: MUGIN_POD,
  },
  {
    id: "mugin-gv400",
    widthM: 0.24,
    heightM: 0.27,
    basis: "pictures",
    note: BY_EYE,
    sections: MUGIN_POD,
  },
  {
    id: "mugin-gv472",
    widthM: 0.272,
    heightM: 0.303,
    basis: "published",
    note: "The inside is published as 262 mm wide and 293 mm high. A 5 mm wall is added all round.",
    sections: MUGIN_POD,
  },
  {
    id: "mugin-gv500",
    widthM: 0.36,
    heightM: 0.4,
    basis: "pictures",
    note: BY_EYE,
    sections: MUGIN_POD,
  },
  {
    id: "mugin-gv600",
    widthM: 0.36,
    heightM: 0.4,
    basis: "pictures",
    note: BY_EYE,
    sections: MUGIN_POD,
  },
  {
    id: "yangda-fw250",
    widthM: 0.19,
    heightM: 0.2,
    basis: "pictures",
    note: BY_EYE,
    sections: EGG_POD,
  },
  {
    id: "yangda-fw320",
    widthM: 0.2,
    heightM: 0.21,
    basis: "pictures",
    note: BY_EYE,
    sections: EGG_POD,
  },
  {
    id: "yangda-sky-fury-max-hybrid",
    widthM: 0.3,
    heightM: 0.33,
    basis: "pictures",
    note: "Taken from a picture from the front, against its published span.",
    sections: EGG_POD,
  },
  {
    id: "foxtech-baby-shark",
    widthM: 0.19,
    heightM: 0.2,
    basis: "pictures",
    note: BY_EYE,
    sections: EGG_POD,
  },
  {
    id: "foxtech-great-shark",
    widthM: 0.23,
    heightM: 0.25,
    basis: "pictures",
    note: BY_EYE,
    sections: EGG_POD,
  },
  {
    id: "yangda-sky-fury",
    widthM: 0.19,
    heightM: 0.2,
    basis: "pictures",
    note: BY_EYE,
    sections: LONG_TAPER,
  },
  {
    id: "yangda-sky-fury-pro",
    widthM: 0.24,
    heightM: 0.25,
    basis: "pictures",
    note: BY_EYE,
    sections: LONG_TAPER,
  },
  {
    id: "yangda-sky-fury-max",
    widthM: 0.24,
    heightM: 0.25,
    basis: "pictures",
    note: BY_EYE,
    sections: LONG_TAPER,
  },
  {
    id: "yangda-fw320-pro",
    widthM: 0.19,
    heightM: 0.2,
    basis: "pictures",
    note: BY_EYE,
    sections: LONG_TAPER,
  },
  {
    id: "yangda-sky-whale-mini",
    widthM: 0.22,
    heightM: 0.23,
    basis: "pictures",
    note: BY_EYE,
    sections: LONG_TAPER,
  },
  {
    id: "yangda-sky-whale",
    widthM: 0.25,
    heightM: 0.26,
    basis: "pictures",
    note: BY_EYE,
    sections: LONG_TAPER,
  },
  {
    id: "foxtech-nimbus",
    widthM: 0.19,
    heightM: 0.18,
    basis: "pictures",
    note: BY_EYE,
    sections:
      "0 10 10 100 -10; 6 38 38 80 -8; 14 66 66 60 -5; 24 90 90 46 -2; 32 100 100 42 0; 50 100 100 42 0; 62 66 66 55 8; 68 26 28 100 16; 100 16 17 100 18",
  },
  {
    id: "heewing-t2-cruza",
    widthM: 0.135,
    heightM: 0.11,
    basis: "pictures",
    note: BY_EYE,
    sections: TUBE_TAIL,
  },
  {
    id: "heewing-t1-ranger",
    widthM: 0.09,
    heightM: 0.075,
    basis: "pictures",
    note: BY_EYE,
    sections: TUBE_TAIL,
  },
  {
    id: "arace-griffin-pro",
    widthM: 0.19,
    heightM: 0.18,
    basis: "pictures",
    note: "Judged by eye against its published span.",
    sections:
      "0 34 30 100 -10; 3 60 56 85 -8; 9 84 82 72 -4; 18 98 98 64 0; 26 100 100 62 0; 48 100 96 62 2; 62 74 68 68 10; 80 46 42 80 18; 100 26 26 100 24",
  },
  {
    id: "arace-roc-pro",
    lengthM: 1.42,
    widthM: 0.213,
    heightM: 0.175,
    basis: "top view",
    note: "Length and widths are scaled off a picture from above by its published span, and the height off one from the front.",
    sections:
      "0 20 22 100 -10; 4 44 46 85 -9; 10 66 68 68 -6; 15 84 85 56 -3; 24 98 98 50 0; 30 100 100 50 0; 48 90 92 50 2; 59 76 76 54 6; 71 57 55 62 12; 83 34 36 80 18; 100 25 28 100 20",
  },
  {
    id: "arace-phoenix",
    widthM: 0.2,
    heightM: 0.19,
    basis: "pictures",
    note: "Judged by eye against its published span.",
    sections:
      "0 30 26 90 -10; 4 58 50 70 -8; 12 86 80 54 -4; 22 100 98 46 0; 34 100 100 46 0; 66 90 88 50 4; 84 66 64 60 10; 100 34 36 90 16",
  },
  {
    id: "mfe-pioneer",
    widthM: 0.265,
    heightM: 0.25,
    basis: "top view",
    note: "Widths are scaled off a picture from above by its published span. The height is judged from the front.",
    sections:
      "0 20 20 100 -10; 4 61 56 80 -8; 7 79 74 68 -6; 12 95 92 58 -3; 21 100 100 52 0; 47 100 100 52 0; 52 82 88 54 4; 64 68 70 58 10; 76 56 54 64 15; 84 50 46 72 17; 100 35 34 100 20",
  },
  {
    id: "mfe-fighter",
    widthM: 0.235,
    heightM: 0.18,
    basis: "height",
    note: "The height is published. Widths are scaled off a picture from above by its published span.",
    sections:
      "0 28 34 100 0; 8 67 68 72 -2; 13 88 86 60 -1; 22 99 98 52 0; 30 100 100 50 0; 49 96 98 50 1; 58 84 84 54 6; 64 73 74 58 10; 73 62 62 64 15; 81 53 52 72 19; 100 42 40 90 24",
  },
  {
    id: "mfe-hero",
    lengthM: 1.14,
    widthM: 0.174,
    heightM: 0.165,
    basis: "top view",
    note: "The length is published. Widths are scaled off a picture from above by its published span, and the height off one from the side.",
    sections:
      "0 30 34 100 -6; 4 61 58 80 -5; 7 71 72 70 -4; 13 97 92 56 -1; 25 100 100 50 0; 51 98 98 50 0; 54 89 92 52 3; 60 77 80 56 7; 66 65 68 60 11; 78 48 50 72 17; 100 31 32 100 22",
  },
  {
    id: "mfe-striver-mini",
    widthM: 0.185,
    heightM: 0.156,
    basis: "height",
    note: "The height is published. The width leaves room for the published 150 mm load bay, with the outline of the MakeFlyEasy Fighter.",
    sections:
      "0 28 34 100 0; 8 67 68 72 -2; 13 88 86 60 -1; 22 99 98 52 0; 30 100 100 50 0; 49 96 98 50 1; 58 84 84 54 6; 64 73 74 58 10; 73 62 62 64 15; 81 53 52 72 19; 100 42 40 90 24",
  },
  {
    id: "mfe-believer",
    widthM: 0.19,
    heightM: 0.185,
    basis: "height",
    note: "The height is published. Widths are scaled off a picture from above by its published span, and the outline off one from the side.",
    sections:
      "0 29 30 100 -10; 3 68 60 80 -8; 6 81 78 70 -6; 8 96 88 62 -4; 11 100 96 58 -2; 20 100 100 56 0; 50 100 98 56 1; 58 86 84 58 7; 67 68 64 64 16; 78 45 44 76 26; 100 30 30 100 34",
  },
  {
    id: "t-drones-va23",
    widthM: 0.17,
    heightM: 0.17,
    basis: "pictures",
    note: BY_EYE,
    sections:
      "0 36 36 100 0; 3 56 56 78 -1; 10 80 80 56 -1; 20 96 96 44 0; 30 100 100 40 0; 48 96 98 40 1; 66 70 72 46 6; 84 42 46 58 12; 100 24 30 80 16",
  },
  {
    id: "t-drones-va17",
    widthM: 0.19,
    heightM: 0.17,
    basis: "pictures",
    note: "Taken from pictures from the front and the side, against its published length.",
    sections:
      "0 10 10 100 -12; 3 38 36 90 -10; 9 66 62 78 -6; 18 90 88 70 -2; 28 100 100 66 0; 40 98 96 66 1; 50 80 74 70 6; 57 40 38 90 14; 61 20 20 100 18; 100 16 17 100 18",
  },
  {
    id: "x-uav-talon",
    widthM: 0.15,
    heightM: 0.16,
    basis: "pictures",
    note: "Taken from a picture of the open body from above, against its published length.",
    sections:
      "0 30 28 100 -8; 2 62 58 100 -7; 6 86 80 88 -5; 12 96 94 72 -2; 22 100 100 62 0; 52 100 100 60 0; 66 82 78 62 8; 82 58 54 70 18; 100 38 38 90 26",
  },
  {
    id: "shield-ai-v-bat",
    widthM: 0.3,
    heightM: 0.3,
    basis: "pictures",
    note: BY_EYE,
    sections:
      "0 36 36 100 0; 3 62 62 85 0; 9 82 82 64 0; 18 92 92 56 0; 40 96 96 54 0; 70 100 100 56 0; 90 96 96 70 0; 100 88 88 90 0",
  },
  {
    id: "aerovironment-raven",
    widthM: 0.1,
    heightM: 0.125,
    basis: "pictures",
    note: "The height is scaled off a picture from the side by its published length. The width is judged by eye.",
    sections:
      "0 56 48 60 4; 5 82 66 40 4; 14 96 84 26 0; 28 100 100 24 0; 38 100 92 26 4; 47 74 62 40 -4; 54 26 24 90 -12; 100 18 16 100 -12",
  },
  {
    id: "aerovironment-puma",
    widthM: 0.16,
    heightM: 0.18,
    basis: "pictures",
    note: BY_EYE,
    sections:
      "0 34 34 90 4; 5 64 60 62 2; 14 90 88 42 0; 26 100 100 36 0; 42 98 96 38 1; 60 68 66 46 8; 80 38 36 64 16; 100 20 20 100 20",
  },
  {
    id: "eflite-apprentice",
    widthM: 0.13,
    heightM: 0.18,
    basis: "pictures",
    note: BY_EYE,
    sections:
      "0 58 44 60 -10; 6 80 54 36 -10; 16 96 66 26 -8; 25 100 88 22 0; 32 100 100 20 6; 50 92 86 22 2; 66 66 60 28 4; 84 38 36 40 10; 100 16 24 60 14",
  },
];

/** What a person is told about a drawn body. */
export const FUSELAGE_BASIS: Record<Fuselage["basis"], string> = {
  published:
    "The body width and height are published. Its outline is from pictures.",
  height: "The body height is published. The rest is from pictures.",
  "top view": "The body is measured from a picture taken from above.",
  pictures: "The body is estimated from pictures.",
};

export const fuselageOf = (id: string | undefined): Fuselage | undefined =>
  FUSELAGES.find((fuselage) => fuselage.id === id);
