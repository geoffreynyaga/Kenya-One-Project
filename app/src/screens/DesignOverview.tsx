import { useState } from "react";
import { Link } from "react-router-dom";
import StudyTimeline, { WorkflowMode } from "./StudyTimeline";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c99700]";

/** Slanted studio floor grid matching the perspective plane of the 3D drone render. */
function StudioFloorGrid() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      preserveAspectRatio="none"
    >
      <defs>
        <pattern
          id="hero-slanted-floor"
          width="112"
          height="64"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 0 32 L 56 0 L 112 32 L 56 64 Z"
            fill="none"
            stroke="#dedad5"
            strokeWidth="1"
          />
          <path
            d="M 28 16 L 84 48 M 84 16 L 28 48"
            fill="none"
            stroke="#e8e5e0"
            strokeWidth="0.75"
          />
        </pattern>
        <linearGradient id="hero-floor-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f1efee" stopOpacity="0.92" />
          <stop offset="28%" stopColor="#f1efee" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#f1efee" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#hero-slanted-floor)" />
      <rect width="100%" height="100%" fill="url(#hero-floor-fade)" />
    </svg>
  );
}

export default function DesignOverview() {
  const [mode, setMode] = useState<WorkflowMode>("drones");

  return (
    <>
      <section className="relative overflow-hidden border-b border-rule-soft bg-[#f1efee]">
        <StudioFloorGrid />
        <div className="relative mx-auto grid max-w-[1440px] items-center gap-6 px-5 py-8 sm:px-8 lg:grid-cols-[42%_1fr] lg:gap-10 lg:px-12 lg:py-10">
          <div className="z-10">
            <h1 className="m-0 text-[clamp(2.2rem,4.1vw,3.75rem)] font-semibold leading-[1.04] tracking-[-0.04em] text-ink">
              Aircraft design in your browser
            </h1>
            <p className="mb-0 mt-4 max-w-[38ch] text-[16px] leading-[1.55] text-ink-body">
              General aviation and drone sizing, geometry and performance
              computed locally.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 max-sm:flex-col">
              <Link
                to="/projects/create"
                className={`border border-[#e0b200] bg-[#f5c400] px-5 py-3 text-center font-mono text-meta font-medium uppercase tracking-label text-ink no-underline hover:bg-[#e0b200] ${focus}`}
              >
                Create aircraft project
              </Link>
              <Link
                to="/drones"
                className={`border border-rule bg-white/90 px-5 py-3 text-center font-mono text-meta font-medium uppercase tracking-label text-ink no-underline hover:border-ink hover:bg-white ${focus}`}
              >
                Open drone studies
              </Link>
            </div>
          </div>

          <figure className="m-0">
            <a
              href="/studies/survey.webp"
              target="_blank"
              rel="noreferrer"
              aria-label="Open full-size VTOL survey drone cutaway in a new tab"
              className={`block ${focus}`}
            >
              <img
                src="/studies/survey-cutout.webp"
                alt="Cutaway of a survey drone with four lift rotors, a nose propeller and a battery under the wing"
                width="1560"
                height="1175"
                className="block w-full"
              />
            </a>
          </figure>
        </div>
      </section>

      <StudyTimeline mode={mode} onModeChange={setMode} />

      <section
        aria-label="Optimization and AI workflows"
        className="border-t border-rule-soft bg-[#f1efee]"
      >
        <div className="mx-auto grid max-w-[1440px] gap-6 px-5 py-10 sm:px-8 md:grid-cols-2 lg:px-12 lg:py-12">
          <div className="rounded-lg bg-studio-panel p-6 shadow-panel">
            <h2 className="m-0 text-[18px] font-semibold tracking-[-0.02em] text-ink">
              Multidisciplinary design optimization (MDO)
            </h2>
            <p className="mb-0 mt-2 text-[14.5px] leading-relaxed text-ink-body">
              Trade wing area, weight, drag and power across linked general
              aviation sheets.
            </p>
          </div>
          <div className="rounded-lg bg-studio-panel p-6 shadow-panel">
            <h2 className="m-0 text-[18px] font-semibold tracking-[-0.02em] text-ink">
              AI-assisted aircraft design
            </h2>
            <p className="mb-0 mt-2 text-[14.5px] leading-relaxed text-ink-body">
              Prepare a study with the{" "}
              <a
                href="/agents/drone-study.md"
                className={`text-ink underline decoration-[#e0b200] decoration-2 underline-offset-4 hover:text-[#947200] ${focus}`}
              >
                drone study guide
              </a>{" "}
              and import it into{" "}
              <Link
                to="/drones"
                className={`text-ink underline decoration-[#e0b200] decoration-2 underline-offset-4 hover:text-[#947200] ${focus}`}
              >
                Drone studies
              </Link>
              .
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-rule-soft bg-paper">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-5 font-mono text-micro tracking-tab text-ink-muted sm:px-8 lg:px-12">
          <span>OSTRICH · AIRCRAFT DESIGN</span>
          <div className="flex flex-wrap gap-6">
            <Link
              to="/projects/create"
              className={`text-ink-muted no-underline hover:text-[#947200] ${focus}`}
            >
              CREATE PROJECT
            </Link>
            <Link
              to="/drones"
              className={`text-ink-muted no-underline hover:text-[#947200] ${focus}`}
            >
              DRONE STUDIES
            </Link>
            <a
              href="/agents/drone-study.md"
              className={`text-ink-muted no-underline hover:text-[#947200] ${focus}`}
            >
              AGENT GUIDE
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}
