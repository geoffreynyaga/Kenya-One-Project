import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { PAGE_BUTTON, PAGE_FOCUS } from "../../components/pageButton";
import { AIRCRAFT_TYPE_CATALOG } from "../../data/aircraftTypes";
import { isUnmannedType } from "../../domain/projects";
import AircraftSketch from "../AircraftSketch";
import { Examples } from "./Examples";
import { TwinPlan } from "./TwinPlan";

const WIDTH = "mx-auto max-w-[1440px] px-4 sm:px-8";
const HEADING = "m-0 text-balance text-section";
const LEAD = "m-0 text-pretty text-[18px] text-ink-body";

const CREWED = AIRCRAFT_TYPE_CATALOG.filter(
  ({ value }) => !isUnmannedType(value)
);

/** Names that need their group to make sense on their own. */
const CATEGORY_NAMES: Record<string, string> = {
  SailPlane_Unpowered: "Sailplane",
  SailPlane_Powered: "Motor glider",
  Homebuilt_Metal_or_Wood: "Homebuilt, metal or wood",
  Homebuilt_Composite: "Homebuilt, composite",
};

const STUDY_FILE = `{
  "format": "ostrich-drone-study",
  "study": {
    "name": "Standard VTOL survey",
    "draft": {
      "choices": {
        "role": "survey",
        "outboundKm": "15",
        "returnKm": "15",
        "ceiling": "120",
        "requiredTime": "20"
      }
    }
  }
}`;

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="m-0 mb-1 text-[19px] font-semibold">{title}</h3>
      <p className="m-0 text-pretty text-ink-body">{children}</p>
    </div>
  );
}

function Check({
  title,
  has,
  needs,
}: {
  title: string;
  has: { label: string; value: string; share: number };
  needs: { label: string; value: string };
}) {
  return (
    <div>
      <h3 className="m-0 mb-4 text-[19px] font-semibold">{title}</h3>
      <div className="flex justify-between gap-4 pb-1.5">
        <span>{has.label}</span>
        <span className="whitespace-nowrap font-semibold text-[#ff7a5f]">
          {has.value}
        </span>
      </div>
      <div className="h-3.5 rounded-[3px] bg-[#2c3236]">
        <div
          className="h-full rounded-[3px] bg-accent"
          style={{ width: `${has.share * 100}%` }}
        />
      </div>
      <div className="flex justify-between gap-4 pb-1.5 pt-4">
        <span>{needs.label}</span>
        <span className="whitespace-nowrap font-semibold">{needs.value}</span>
      </div>
      <div className="h-3.5 rounded-[3px] bg-[#c6cacd]" />
    </div>
  );
}

export default function Landing() {
  const footerLink = `py-2.5 text-ink underline ${PAGE_FOCUS}`;
  return (
    <main className="text-[16px] leading-[1.5] text-ink">
      <section className="relative flex flex-col overflow-hidden lg:min-h-[704px]">
        <img
          src="/studies/hero.webp"
          alt="Survey drone cut away to show its ribs, spar, battery and payload, 2.948 metres span and 1.934 metres long"
          width="2880"
          height="1500"
          className="order-2 block aspect-[1.25] w-full object-cover object-[100%_40%] lg:absolute lg:inset-0 lg:aspect-auto lg:h-full"
        />
        <div className={`relative w-full ${WIDTH}`}>
          <h1 className="m-0 max-w-[700px] pt-10 text-display lg:pt-16">
            Aircraft design
            <br />
            in your browser
          </h1>
          <p className="m-0 max-w-[410px] text-pretty pt-7 text-[19px] leading-[1.45] text-ink-body">
            Size a light aircraft or a drone, and see whether it flies the
            mission. Open source, and every calculation runs on your own
            machine.
          </p>
          <div className="flex flex-wrap gap-2.5 pb-8 pt-7">
            <Link to="/projects/create" className={PAGE_BUTTON.go}>
              Design an aircraft
            </Link>
            <Link to="/drones/create" className={PAGE_BUTTON.ink}>
              Design a drone
            </Link>
          </div>
        </div>
      </section>

      <section
        className={`${WIDTH} grid items-center gap-x-12 gap-y-8 pt-[72px] lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]`}
      >
        <div>
          <h2 className={`${HEADING} pb-5`}>See the whole aircraft in 3D</h2>
          <p className={`${LEAD} max-w-[460px]`}>
            Each part appears as you set its dimensions and position. Rotate
            the aircraft or switch to a cutaway to see how the seats, engine,
            fuel tanks and landing gear fit together.
          </p>
        </div>
        <img
          src="/images/ga-aluminium.webp"
          alt="Single-engine light aircraft with an aluminium skin, seen from above and in front"
          width="1600"
          height="1000"
          loading="lazy"
          className="render-ground block aspect-[1.6] w-full object-contain lg:order-first"
        />
      </section>

      <section className={`${WIDTH} pb-[88px] pt-[72px]`}>
        <div className="flex flex-wrap items-baseline justify-between gap-4 pb-8">
          <h2 className={HEADING}>Open an example</h2>
          <Link to="/gallery" className={PAGE_BUTTON.quiet}>
            Browse design gallery
          </Link>
        </div>
        <Examples />
      </section>

      <section className="border-t border-studio-rule">
        <div className={`${WIDTH} pb-[88px] pt-[72px]`}>
          <h2 className={`${HEADING} pb-10`}>
            Start from any of {CREWED.length} crewed categories
          </h2>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(180px,45%),1fr))] gap-x-4 gap-y-7 p-0">
            {CREWED.map(({ value, label }) => (
              <li key={value} className="text-center text-[14px] leading-[1.3]">
                <AircraftSketch type={value} className="block h-[76px] w-full" />
                <span className="block pt-1">
                  {CATEGORY_NAMES[value] ?? label}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="bg-studio-panel">
        <div
          className={`${WIDTH} flex flex-wrap items-center gap-x-[72px] gap-y-10 py-[104px]`}
        >
          <div className="min-w-0 flex-[1_1_380px] max-sm:basis-full">
            <h2 className={`${HEADING} pb-5`}>
              Let an AI agent draft the first study
            </h2>
            <p className={`${LEAD} max-w-[460px] pb-7`}>
              Give your agent the study guide. It writes a drone study file, you
              import it, and every value it guessed waits for you to confirm.
            </p>
            <a href="/agents/drone-study.md" className={PAGE_BUTTON.ink}>
              Read the agent guide
            </a>
          </div>
          <pre className="m-0 min-w-0 flex-[1.3_1_480px] overflow-x-auto rounded-lg bg-studio-canvas px-8 py-7 font-[ui-monospace,Menlo,Consolas,monospace] text-[15px] leading-[1.7] max-sm:basis-full max-sm:px-5">
            {STUDY_FILE}
          </pre>
        </div>
      </section>

      <section className="pb-[72px]">
        <div
          className={`${WIDTH} flex flex-wrap items-end justify-between gap-x-16 gap-y-4 pb-10 pt-[88px]`}
        >
          <h2 className={`${HEADING} max-w-[760px] flex-[1_1_520px] max-sm:basis-full`}>
            A light aircraft, worked out sheet by sheet
          </h2>
          <p className={`${LEAD} flex-[0_1_440px]`}>
            Twenty linked sheets take a light twin from its first weight
            estimate to its rudder. Each sheet hands its result to the next.
          </p>
        </div>
        <div className="relative mx-auto max-w-[1440px]">
          <div className="overflow-x-auto">
            <TwinPlan />
          </div>
          <div className="flex flex-wrap gap-x-12 gap-y-7 px-4 pt-6 sm:px-8 xl:block xl:p-0">
            <div className="flex-[1_1_260px] xl:absolute xl:bottom-[72px] xl:left-8 xl:w-[300px]">
              <Topic title="Sizing">
                Takeoff weight, wing area, mission, stall limits, component
                weights, flight envelope, airfoil, drag, structure, 3D layout and
                cost
              </Topic>
            </div>
            <div className="grid flex-[1_1_260px] gap-5 xl:absolute xl:bottom-[72px] xl:right-8 xl:w-[300px]">
              <Topic title="Performance">
                Takeoff, climb, cruise, range and landing
              </Topic>
              <Topic title="Control">
                Tail arm, aileron, elevator and rudder
              </Topic>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-studio-panel">
        <div
          className={`${WIDTH} flex flex-wrap items-center gap-x-[72px] gap-y-12 py-[104px]`}
        >
          <img
            src="/studies/packing.webp"
            alt="Battery, cargo box and speed controller packed under the wing spar, with the centre of gravity marked"
            width="1350"
            height="950"
            loading="lazy"
            className="aspect-[1350/950] min-w-0 flex-[1.4_1_520px] rounded-lg object-cover max-sm:basis-full"
          />
          <div className="min-w-0 flex-[1_1_380px] max-sm:basis-full">
            <h2 className={`${HEADING} pb-9`}>Pack the drone before you build it</h2>
            <div className="grid gap-6">
              <Topic title="Mission and launch">
                Set cruise range, altitude, flight time and payload, then choose
                how it launches and lands.
              </Topic>
              <Topic title="Airframe and equipment">
                Begin empty or from a real reference aircraft. Place propulsion,
                batteries and avionics, and watch the balance point move.
              </Topic>
              <Topic title="Mass, energy and trade-offs">
                Check that takeoff mass closes and the battery keeps its
                reserve, then compare candidates across revisions.
              </Topic>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-ink text-white">
        <div className={`${WIDTH} flex flex-wrap gap-x-24 gap-y-14 py-[104px]`}>
          <div className="min-w-0 flex-[1_1_380px] max-sm:basis-full">
            <h2 className={`${HEADING} pb-5`}>
              It tells you when a design won’t work
            </h2>
            <p className="m-0 max-w-[460px] text-pretty text-[18px] text-[#c6cacd]">
              The cargo VTOL above carries 20 kg on paper. Ostrich found that it
              can neither hover nor finish its two-hour mission, before anyone
              cut a rib.
            </p>
          </div>
          <div className="grid min-w-0 flex-[1.3_1_480px] gap-11 max-sm:basis-full">
            <Check
              title="Energy for the two-hour mission"
              has={{
                label: "Battery after reserve",
                value: "703 Wh",
                share: 703 / 3243,
              }}
              needs={{
                label: "Needed for climb and wing-borne flight",
                value: "3,243 Wh",
              }}
            />
            <Check
              title="Hover thrust against weight"
              has={{
                label: "Four rotors, from bench data",
                value: "56%",
                share: 0.56,
              }}
              needs={{ label: "Needed to balance weight", value: "100%" }}
            />
            <p className="m-0 text-[15px] text-[#a9afb3]">
              Development build. Energy excludes hover and transition.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-studio-rule">
        <div
          className={`${WIDTH} flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-5`}
        >
          <span className="text-ink-muted">
            Ostrich is open-source aircraft design software
          </span>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-7 gap-y-1">
            <Link to="/projects" className={footerLink}>
              Projects
            </Link>
            <Link to="/gallery" className={footerLink}>
              Gallery
            </Link>
            <a href="/agents/drone-study.md" className={footerLink}>
              Agent guide
            </a>
            <a
              href="https://github.com/geoffreynyaga/ostrich"
              className={footerLink}
            >
              GitHub
            </a>
          </nav>
        </div>
      </footer>
    </main>
  );
}
