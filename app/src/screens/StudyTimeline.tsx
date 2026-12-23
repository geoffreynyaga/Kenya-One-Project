import { Link } from "react-router-dom";
import RangeStudy from "./RangeStudy";

export type WorkflowMode = "aviation" | "drones";

interface PlateCard {
  code: string;
  title: string;
  preview: string;
  full: string;
  alt: string;
  surface: "field" | "studio";
  note?: string;
}

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const aviationLeft: PlateCard[] = [
  {
    code: "03 · CONTROL SURFACES",
    title: "Aileron sizing",
    preview: "aileron",
    full: "aileron",
    alt: "To-scale wing planform showing aileron spanwise stations, chord ratio, maximum deflection and roll effectiveness",
    surface: "field",
  },
  {
    code: "05 · WING & AIRFOIL",
    title: "NACA section and planform",
    preview: "wing",
    full: "wing",
    alt: "Ostrich wing editor with the NACA 4412 airfoil section and plan and front views of a tapered wing",
    surface: "field",
  },
  {
    code: "07 · COST ANALYSIS",
    title: "Break-even economics",
    preview: "cost",
    full: "cost",
    alt: "Break-even cost and revenue graph plotted against units produced across three selling price scenarios",
    surface: "field",
  },
];

const aviationRight: PlateCard[] = [
  {
    code: "02 · WING AREA & POWER",
    title: "Constraint diagram (Sref)",
    preview: "area",
    full: "area",
    alt: "Constraint diagram plotting power loading against wing loading with stall, takeoff, climb, ceiling and maximum speed limits",
    surface: "field",
  },
  {
    code: "04 · WEIGHT SIZING",
    title: "Four-method MTOW sweep",
    preview: "mtow",
    full: "mtow",
    alt: "Weight sizing sweep comparing Raymer, Gudmundsson, Roskam and Sadraey fuel-fraction intersections",
    surface: "field",
  },
  {
    code: "06 · FLIGHT ENVELOPE",
    title: "Manoeuvre envelope (V–n)",
    preview: "envelope",
    full: "envelope",
    alt: "Manoeuvre envelope plotting positive and negative load factor limits against airspeed",
    surface: "field",
  },
];

const droneLeft: PlateCard[] = [
  {
    code: "01 · MISSION LAYOUT",
    title: "20 kg internal payload",
    preview: "top-view",
    full: "top",
    alt: "Top view of the cargo box and battery positioned between the four lift rotors",
    surface: "studio",
  },
  {
    code: "03 · 3D PACKAGING",
    title: "Airframe cutaway",
    preview: "equipment-view",
    full: "equipment",
    alt: "Three-dimensional cutaway showing the battery ahead of the cargo box beneath the wing",
    surface: "studio",
  },
  {
    code: "05 · BLENDED WING",
    title: "Exposed ribs and bay",
    preview: "bwb-view",
    full: "bwb",
    alt: "Swept blended wing with exposed ribs and a central equipment compartment",
    surface: "studio",
  },
];

const droneRightTop: PlateCard = {
  code: "02 · 2D FUSELAGE",
  title: "Profiles and cross sections",
  preview: "fuselage-view",
  full: "fuselage",
  alt: "Side, top and cross-section drawings of the VTOL fuselage with the wing root marked",
  surface: "studio",
  note: "20 kg VTOL study · failed endurance and hover checks",
};

const droneRightBottom: PlateCard[] = [
  {
    code: "06 · EQUIPMENT BAY",
    title: "Wing spar clearance",
    preview: "bay-view",
    full: "bay",
    alt: "Close view of equipment packed inside the transparent fuselage beneath the wing",
    surface: "studio",
    note: "20 kg VTOL study · failed endurance and hover checks",
  },
  {
    code: "07 · TAIL-SITTER",
    title: "Twin-propeller layout",
    preview: "tail-view",
    full: "tail",
    alt: "Tailless aircraft with twin propellers and equipment between the motors",
    surface: "studio",
  },
];

// Rounded values from the 20 kg electric VTOL study, single 12S 22 Ah pack.
const comparisons = [
  {
    title: "Energy for two-hour mission",
    available: "Battery after reserve",
    required: "Climb and wing-borne flight",
    values: ["703 Wh", "3,243 Wh"],
    ratio: 703 / 3243,
  },
  {
    title: "Hover lift thrust vs. weight",
    available: "Four rotors on bench",
    required: "Weight balance (100%)",
    values: ["56%", "100%"],
    ratio: 0.56,
  },
];

function Plate({ card }: { card: PlateCard }) {
  const href = `/studies/${card.full}.webp`;
  return (
    <figure
      className={`m-0 border border-rule ${
        card.surface === "studio" ? "bg-studio-canvas" : "bg-field"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule-soft bg-paper px-4 py-2 font-mono text-micro tracking-tab">
        <span className="text-ink-label">{card.code}</span>
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open full-size ${card.title} image in a new tab`}
          className={`text-ink-muted no-underline hover:text-accent ${focus}`}
        >
          {card.full !== card.preview ? "FULL WORKSPACE ↗" : "FULL SIZE ↗"}
        </a>
      </div>
      <a href={href} target="_blank" rel="noreferrer" className={`block ${focus}`}>
        <img
          src={`/studies/${card.preview}.webp`}
          alt={card.alt}
          decoding="async"
          className="block w-full"
        />
      </a>
      {card.note ? (
        <figcaption className="border-t border-rule-soft bg-paper px-4 py-2 font-mono text-micro text-accent-dark">
          {card.note}
        </figcaption>
      ) : null}
    </figure>
  );
}

function MissionChecksCard() {
  return (
    <figure className="m-0 border border-rule bg-field">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule-soft bg-paper px-4 py-2 font-mono text-micro tracking-tab">
        <span className="text-ink-label">04 · MISSION CHECKS</span>
        <span className="text-accent-dark">FAILED ENDURANCE &amp; HOVER</span>
      </div>
      <div className="grid gap-6 p-4 sm:p-5">
        {comparisons.map((chart) => (
          <div key={chart.title}>
            <div className="text-[15px] font-medium text-ink">
              {chart.title}
            </div>
            {[chart.available, chart.required].map((label, i) => (
              <div key={label} className="mt-3">
                <div className="mb-1 flex items-end justify-between gap-3 text-[13px]">
                  <span className="text-ink-body">{label}</span>
                  <span className="whitespace-nowrap font-mono text-value font-medium text-ink">
                    {chart.values[i]}
                  </span>
                </div>
                <div aria-hidden="true" className="h-2.5 bg-panel">
                  <div
                    className={i ? "h-full bg-ink-muted" : "h-full bg-accent"}
                    style={{ width: i ? "100%" : `${chart.ratio * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
      <figcaption className="border-t border-rule-soft bg-paper px-4 py-2 font-mono text-micro text-ink-muted">
        20 kg VTOL packaging study · Development build · Excludes hover and
        transition energy
      </figcaption>
    </figure>
  );
}

export default function StudyTimeline({
  mode,
  onModeChange,
}: {
  mode: WorkflowMode;
  onModeChange: (next: WorkflowMode) => void;
}) {
  const isAviation = mode === "aviation";

  return (
    <section aria-label="Aircraft design screenshots" className="bg-paper">
      <div className="border-b border-rule bg-panel/60">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-3 sm:px-8 lg:px-12">
          <div
            role="group"
            aria-label="Aircraft workflow"
            className="inline-grid grid-cols-2 border border-rule bg-panel p-0.5"
          >
            <button
              type="button"
              aria-pressed={!isAviation}
              onClick={() => onModeChange("drones")}
              className={`flex items-center gap-2 px-4 py-2 font-mono text-meta font-medium tracking-tab transition-colors sm:px-5 ${focus} ${
                !isAviation
                  ? "bg-field text-ink shadow-edited"
                  : "bg-transparent text-ink-muted hover:text-ink"
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  !isAviation ? "bg-accent" : "bg-rule"
                }`}
              />
              DRONES
            </button>

            <button
              type="button"
              aria-pressed={isAviation}
              onClick={() => onModeChange("aviation")}
              className={`flex items-center gap-2 px-4 py-2 font-mono text-meta font-medium tracking-tab transition-colors sm:px-5 ${focus} ${
                isAviation
                  ? "bg-field text-ink shadow-edited"
                  : "bg-transparent text-ink-muted hover:text-ink"
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  isAviation ? "bg-accent" : "bg-rule"
                }`}
              />
              GENERAL AVIATION
            </button>
          </div>

          <span className="font-mono text-micro text-ink-muted">
            {isAviation
              ? "Live MTOW solver + workspace sheets"
              : "Development build · 20 kg VTOL failed endurance and hover checks"}
          </span>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
        {isAviation ? (
          <div key="aviation">
            <div className="grid items-start gap-5 lg:grid-cols-2">
              <div className="grid gap-5">
                <RangeStudy />
                {aviationLeft.map((card) => (
                  <Plate key={card.code} card={card} />
                ))}
              </div>
              <div className="grid gap-5">
                {aviationRight.map((card) => (
                  <Plate key={card.code} card={card} />
                ))}
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border border-rule bg-panel px-5 py-3.5">
              <span className="font-mono text-micro tracking-tab text-ink-muted">
                GENERAL AVIATION WORKSPACE · ALL CALCULATIONS RUN LOCALLY
              </span>
              <Link
                to="/projects/create"
                className={`border border-accent bg-accent px-5 py-2 font-mono text-meta font-medium tracking-label text-white no-underline hover:bg-accent-dark ${focus}`}
              >
                CREATE AIRCRAFT PROJECT →
              </Link>
            </div>
          </div>
        ) : (
          <div key="drones">
            <div className="grid items-start gap-5 lg:grid-cols-2">
              <div className="grid gap-5">
                {droneLeft.map((card) => (
                  <Plate key={card.code} card={card} />
                ))}
              </div>
              <div className="grid gap-5">
                <Plate card={droneRightTop} />
                <MissionChecksCard />
                {droneRightBottom.map((card) => (
                  <Plate key={card.code} card={card} />
                ))}
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border border-rule bg-panel px-5 py-3.5">
              <span className="font-mono text-micro tracking-tab text-ink-muted">
                DRONE WORKSPACE · FIXED-WING &amp; VTOL STUDIES
              </span>
              <Link
                to="/drones"
                className={`border border-accent bg-accent px-5 py-2 font-mono text-meta font-medium tracking-label text-white no-underline hover:bg-accent-dark ${focus}`}
              >
                OPEN DRONE STUDIES →
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
