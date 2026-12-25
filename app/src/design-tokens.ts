/*
 * Ostrich design language — token source.
 *
 * This file is the single source for both the Tailwind theme (see
 * tailwind.config.ts) and for code that needs the raw values in JavaScript,
 * such as Plotly figure styling.
 */

const colors = {
  // Three tones and no more: page, panel, figure field.
  paper: "#faf9f6",
  panel: "#f4f2ee",
  field: "#ffffff",

  // Graphite. Everything that is not the accent.
  ink: {
    DEFAULT: "#14171a",
    body: "#3f454b",
    muted: "#5a6068",
    label: "#6b7280",
    faint: "#8a8f96",
  },

  // Vermilion is the only chromatic colour: active rule, primary method,
  // design point, the value carried forward, and SOLVE.
  accent: {
    DEFAULT: "#e8452b",
    dark: "#b7361f",
    wash: "#fdece7",
  },

  // Comparison series rank by weight and dash, never by hue.
  series: {
    compare: "#a6abb1",
    faint: "#c9ccd0",
  },

  // The constraint diagram is the one place that spends hue beyond the
  // accent, because Gundmundsson's Fig. 3-5 does and for his reasons. Both
  // of these are for that figure alone; nothing else in the app may use them.
  figure: {
    // A certification limit is not a comparison series to be ranked by
    // weight and dash. It is the line the design may not cross.
    regulatory: "#1f7a44",
    // Fig. 3-5 draws the turn and climb requirements in blue and the other
    // three in black. Both blue curves run alongside a black one — turn
    // beside airspeed, climb beside T-O — so in graphite alone each pair
    // reads as a single line.
    turnAndClimb: "#1c4fa1",
  },

  // The drone workspace floats its panels over a drawing that fills the window.
  studio: {
    canvas: "#f1f0ec",
    panel: "#fdfcfa",
    fill: "#eceae5",
    // Behind segmented controls and example pickers on the canvas.
    trough: "#e6e4df",
    // Chart gridlines and page dividers.
    rule: "#dcdad4",
  },

  // Waiting on the person: estimates to confirm and the one pending action.
  attention: {
    DEFAULT: "#f5c400",
    hover: "#ffd52e",
    wash: "#fff1b8",
    line: "#8a6d00",
  },

  // Hairlines.
  rule: {
    DEFAULT: "rgba(20,23,26,0.22)",
    mid: "rgba(20,23,26,0.18)",
    cell: "rgba(20,23,26,0.16)",
    soft: "rgba(20,23,26,0.12)",
    hair: "rgba(20,23,26,0.08)",
    grid: "rgba(20,23,26,0.09)",
    draft: "rgba(20,23,26,0.045)",
  },
};

// Figtree everywhere. Plex Mono stays only on sheets that still use the old layout.
const fontFamily = {
  sans: ["Figtree", "system-ui", "sans-serif"],
  mono: ["IBM Plex Mono", "ui-monospace", "monospace"],
  // Words and figures in the drone workspace.
  studio: ["Figtree", "system-ui", "sans-serif"],
};

const fontSize = {
  // Glyph badges and the smallest annotations on a figure.
  tag: ["9px", "1"],
  label: ["10px", "1"],
  micro: ["10.5px", "1"],
  meta: ["11px", "1"],
  note: ["11.5px", "1"],
  body: ["12.5px", "1.5"],
  value: ["13px", "1"],
  "value-lg": ["15px", "1"],
  // The figure a sheet leads with, in the summary band across its head.
  readout: ["18px", "1"],
  sheet: ["20px", "1.1"],
  // Workspace sizes: a note, text, a panel heading, a leading figure, a title.
  small: ["13px", "1.4"],
  copy: ["14px", "1.45"],
  lead: ["18px", "1.3"],
  stat: ["20px", { lineHeight: "1.3", letterSpacing: "-0.01em" }],
  title: [
    "26px",
    { lineHeight: "1.2", letterSpacing: "-0.015em", fontWeight: "600" },
  ],
  // Page titles outside the workspaces.
  display: [
    "clamp(44px, 6vw, 88px)",
    { lineHeight: "0.98", letterSpacing: "-0.04em", fontWeight: "600" },
  ],
  section: [
    "clamp(34px, 3.6vw, 50px)",
    { lineHeight: "1.04", letterSpacing: "-0.03em", fontWeight: "600" },
  ],
};

const letterSpacing = {
  band: "0.1em",
  tab: "0.14em",
  label: "0.16em",
};

// The drafting grid is the page background only — figures get their own field.
const backgroundImage = {
  draft:
    "linear-gradient(rgba(20,23,26,0.045) 1px, transparent 1px)," +
    "linear-gradient(90deg, rgba(20,23,26,0.045) 1px, transparent 1px)",
};

const backgroundSize = {
  "grid-32": "32px 32px",
};

const boxShadow = {
  // Marks the field last edited.
  edited: `inset 0 -2px 0 ${colors.accent.DEFAULT}`,
  // Marks the governing row / the value carried forward.
  carried: `inset 2px 0 0 ${colors.accent.DEFAULT}`,
  // Lifts a floating panel off the drawing behind it.
  panel: "0 1px 2px rgba(20,23,26,0.08)",
  // Raises the chosen option in a set off its track.
  chosen: "0 1px 3px rgba(20,23,26,0.22)",
};

export default {
  colors,
  fontFamily,
  fontSize,
  letterSpacing,
  backgroundImage,
  backgroundSize,
  boxShadow,
};
