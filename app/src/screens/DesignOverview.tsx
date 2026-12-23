import { useState } from "react";
import { Link } from "react-router-dom";
import StudyTimeline, { WorkflowMode } from "./StudyTimeline";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export default function DesignOverview() {
  const [mode, setMode] = useState<WorkflowMode>("drones");

  return (
    <>
      <section className="border-b border-rule bg-panel bg-draft bg-grid-32">
        <div className="mx-auto grid max-w-[1440px] items-center gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[42%_1fr] lg:gap-12 lg:px-12 lg:py-10">
          <div>
            <p className="m-0 font-mono text-label font-medium tracking-label text-ink-label">
              OPEN-SOURCE AIRCRAFT DESIGN
            </p>
            <h1 className="mb-0 mt-3 text-[clamp(2.2rem,4.1vw,3.75rem)] font-semibold leading-[1.04] tracking-[-0.04em] text-ink">
              Aircraft design in your browser
            </h1>
            <p className="mb-0 mt-4 max-w-[38ch] text-[16px] leading-[1.55] text-ink-body">
              General aviation and drone sizing, geometry and performance
              computed locally.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 max-sm:flex-col">
              <Link
                to="/projects/create"
                className={`border border-accent bg-accent px-5 py-3 text-center font-mono text-meta font-medium uppercase tracking-label text-white no-underline hover:bg-accent-dark ${focus}`}
              >
                Create aircraft project
              </Link>
              <Link
                to="/drones"
                className={`border border-rule bg-field px-5 py-3 text-center font-mono text-meta font-medium uppercase tracking-label text-ink no-underline hover:border-ink hover:bg-paper ${focus}`}
              >
                Open drone studies
              </Link>
            </div>
          </div>

          <figure className="m-0 border border-rule bg-studio-canvas">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule-soft bg-paper px-4 py-2 font-mono text-micro tracking-tab text-ink-label">
              <span>VTOL SURVEY DRONE</span>
              <span>DEVELOPMENT BUILD</span>
            </div>
            <a
              href="/studies/survey.webp"
              target="_blank"
              rel="noreferrer"
              aria-label="Open full-size VTOL survey drone cutaway in a new tab"
              className={`block ${focus}`}
            >
              <img
                src="/studies/survey.webp"
                alt="Cutaway of a survey drone with four lift rotors, a nose propeller and a battery under the wing"
                width="1560"
                height="1175"
                className="block w-full bg-studio-canvas"
              />
            </a>
          </figure>
        </div>
      </section>

      <StudyTimeline mode={mode} onModeChange={setMode} />

      <section
        aria-label="Optimization and AI workflows"
        className="border-t border-rule bg-panel bg-draft bg-grid-32"
      >
        <div className="mx-auto grid max-w-[1440px] gap-5 px-5 py-8 sm:px-8 md:grid-cols-2 lg:px-12 lg:py-10">
          <div className="border border-rule bg-field p-5">
            <h2 className="m-0 text-[18px] font-semibold tracking-[-0.02em] text-ink">
              Multidisciplinary design optimization (MDO)
            </h2>
            <p className="mb-0 mt-2 text-[14.5px] leading-relaxed text-ink-body">
              Trade wing area, weight, drag and power across linked general
              aviation sheets.
            </p>
          </div>
          <div className="border border-rule bg-field p-5">
            <h2 className="m-0 text-[18px] font-semibold tracking-[-0.02em] text-ink">
              AI-assisted aircraft design
            </h2>
            <p className="mb-0 mt-2 text-[14.5px] leading-relaxed text-ink-body">
              Prepare a study with the{" "}
              <a
                href="/agents/drone-study.md"
                className={`text-ink underline underline-offset-4 hover:text-accent-dark ${focus}`}
              >
                drone study guide
              </a>{" "}
              and import it into{" "}
              <Link
                to="/drones"
                className={`text-ink underline underline-offset-4 hover:text-accent-dark ${focus}`}
              >
                Drone studies
              </Link>
              .
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-rule bg-paper">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-5 font-mono text-micro tracking-tab text-ink-muted sm:px-8 lg:px-12">
          <span>OSTRICH · OPEN-SOURCE AIRCRAFT DESIGN</span>
          <div className="flex flex-wrap gap-6">
            <Link
              to="/projects/create"
              className={`text-ink-muted no-underline hover:text-accent ${focus}`}
            >
              CREATE PROJECT
            </Link>
            <Link
              to="/drones"
              className={`text-ink-muted no-underline hover:text-accent ${focus}`}
            >
              DRONE STUDIES
            </Link>
            <a
              href="/agents/drone-study.md"
              className={`text-ink-muted no-underline hover:text-accent ${focus}`}
            >
              AGENT GUIDE
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}
