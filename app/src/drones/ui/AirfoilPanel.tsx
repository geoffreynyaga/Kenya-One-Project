import { useState } from "react";
import { Link } from "react-router-dom";

import { SectionAnalysis } from "../../components/airfoils/SectionAnalysis";

import {
  AIRFOIL_KEY,
  selectedAirfoil,
  UAV_AIRFOIL_PRESETS,
  wingReynolds,
} from "../model/airfoil";
import { THICKNESS, type Geometry } from "../model/designFields";
import { toText, writeChoices } from "../model/fields";
import { useStudy } from "../state/StudyProvider";
import { PanelSection } from "./StepFrame";

const formatRe = (re: number) =>
  re >= 1e6 ? `${(re / 1e6).toFixed(2)}M` : `${Math.round(re / 1000)}k`;

/** Analytic NACA 4-/5-digit airfoil picker and cruise Reynolds readout for Design. */
export function AirfoilPanel({ geometry }: { geometry: Geometry }) {
  const { study, update } = useStudy();
  const { draft } = study;
  const thicknessPct = geometry.thickness !== null ? geometry.thickness * 100 : null;
  const current = selectedAirfoil(draft, thicknessPct);
  const [text, setText] = useState(draft.choices[AIRFOIL_KEY] ?? "");
  const reynolds = wingReynolds(draft, geometry);

  const write = (changes: Record<string, string>) =>
    update((prev) => ({ ...prev, draft: writeChoices(prev.draft, changes) }));

  const apply = (designation: string) => {
    setText(designation);
    write({ [AIRFOIL_KEY]: designation });
  };

  const { section } = current;
  const outlinePath = section
    ? [
        ...section.coordinates.upperX.map(
          (x, i) =>
            `${i === 0 ? "M" : "L"}${(10 + x * 240).toFixed(1)},${(
              44 -
              section.coordinates.upperY[i] * 240
            ).toFixed(1)}`
        ),
        ...[...section.coordinates.lowerX]
          .reverse()
          .map(
            (x, idx) =>
              `L${(10 + x * 240).toFixed(1)},${(
                44 -
                section.coordinates.lowerY[
                  section.coordinates.lowerY.length - 1 - idx
                ] *
                  240
              ).toFixed(1)}`
          ),
        "Z",
      ].join(" ")
    : "";
  const camberPath = section
    ? section.coordinates.camberX
        .map(
          (x, i) =>
            `${i === 0 ? "M" : "L"}${(10 + x * 240).toFixed(1)},${(
              44 -
              section.coordinates.camberY[i] * 240
            ).toFixed(1)}`
        )
        .join(" ")
    : "";

  const sectionTcPct = section
    ? Math.round(section.thicknessToChord * 1000) / 10
    : null;
  const thicknessDiffers =
    sectionTcPct !== null &&
    thicknessPct !== null &&
    Math.abs(sectionTcPct - thicknessPct) > 0.2;

  return (
    <PanelSection
      title="Airfoil section"
      hint={{
        label: "Airfoil section",
        body: "Analytic NACA 4-digit, 5-digit standard, and 5-digit reflexed wing sections with thin-airfoil theory coefficients. Reflexed 5-digit sections (e.g. 23112) suit tailless flying wings.",
        cite: "Abbott & von Doenhoff, Theory of Wing Sections; NACA Reports 460 & 610",
      }}
    >
      <div className="flex flex-wrap gap-1.5">
        {UAV_AIRFOIL_PRESETS.map((preset) => {
          const active = !current.isDefault && current.designation === preset.designation;
          return (
            <button
              key={preset.designation}
              type="button"
              title={preset.note}
              onClick={() => apply(preset.designation)}
              className={`rounded-md px-2 py-1 text-small transition-colors ${
                active
                  ? "bg-ink font-medium text-white"
                  : "bg-studio-fill text-ink hover:bg-studio-rule"
              }`}
            >
              {preset.designation}
            </button>
          );
        })}
      </div>

      <div className="mt-2.5 flex items-center gap-2">
        <label htmlFor="drone-naca-input" className="text-small text-ink-muted">
          NACA
        </label>
        <input
          id="drone-naca-input"
          value={text}
          placeholder={current.designation}
          onChange={(event) => {
            const next = event.target.value;
            setText(next);
            write({ [AIRFOIL_KEY]: next.trim() });
          }}
          className="min-w-0 flex-1 border-b border-dashed border-ink-faint bg-transparent pb-0.5 text-copy text-ink outline-none focus:border-ink"
        />
      </div>

      {current.error ? (
        <p className="mb-0 mt-1.5 text-small text-accent-dark">{current.error}</p>
      ) : null}

      {section ? (
        <>
          <svg
            viewBox="0 0 260 88"
            role="img"
            aria-label={`NACA ${current.designation} airfoil profile`}
            className="mt-3 block w-full"
          >
            <line
              x1={10}
              x2={250}
              y1={44}
              y2={44}
              stroke="currentColor"
              strokeOpacity={0.15}
              strokeDasharray="3 3"
            />
            <path d={outlinePath} fill="#14171a" fillOpacity={0.08} stroke="#14171a" strokeWidth={1.5} />
            <path d={camberPath} fill="none" stroke="#5a6068" strokeWidth={1} strokeDasharray="3 2" />
          </svg>

          <dl className="m-0 mt-2 flex flex-col gap-1 text-small">
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Section</dt>
              <dd className="m-0 font-semibold text-ink">
                NACA {current.designation}
                {current.isDefault ? " (default)" : ""}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Max thickness / position</dt>
              <dd className="m-0 text-ink">
                {toText(section.thicknessToChord * 100, 1)}% at{" "}
                {toText(section.maxThicknessPosition * 100, 0)}% c
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Zero-lift angle</dt>
              <dd className="m-0 text-ink">
                {toText(section.theory.zeroLiftAlphaDeg, 2)}°
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Pitching moment Cm,c/4</dt>
              <dd className="m-0 text-ink">
                {toText(section.theory.momentCoefficientQuarterChord, 3)}
              </dd>
            </div>
          </dl>

          {thicknessDiffers && sectionTcPct !== null ? (
            <button
              type="button"
              onClick={() => write({ [THICKNESS.id]: toText(sectionTcPct, 1) })}
              className="mt-2.5 w-full rounded-md bg-studio-fill px-2.5 py-1.5 text-small font-medium text-ink hover:bg-studio-rule"
            >
              Set wing thickness to {toText(sectionTcPct, 1)}%
            </button>
          ) : null}
        </>
      ) : null}

      {reynolds ? (
        <div className="mt-3 border-t border-studio-fill pt-2.5">
          <div className="mb-1 text-small font-medium text-ink">
            Cruise Reynolds numbers
          </div>
          <dl className="m-0 flex flex-col gap-1 text-small">
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Root / MAC / Tip</dt>
              <dd className="m-0 text-ink">
                {formatRe(reynolds.rootRe)} / {formatRe(reynolds.macRe)} /{" "}
                {formatRe(reynolds.tipRe)}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Cruise Mach</dt>
              <dd className="m-0 text-ink">{reynolds.mach.toFixed(3)}</dd>
            </div>
          </dl>
          {reynolds.lowReWarning ? (
            <p className="mb-0 mt-1.5 text-small text-ink-muted">
              Tip Reynolds number is below 200k; thin laminar-bubble effects can
              reduce section CL max compared with full-scale tunnel data.
            </p>
          ) : null}
        </div>
      ) : null}
      <SectionAnalysis
        designation={
          current.isDefault || draft.provisional.includes(AIRFOIL_KEY)
            ? null
            : section?.designation ?? null
        }
        cruise={reynolds}
        missingCruise={
          <p className="text-accent-dark">
            Confirm the wing dimensions,{" "}
            <Link className="underline" to={`/drones/${study.id}/sizing`}>
              cruise speed
            </Link>{" "}
            and{" "}
            <Link className="underline" to={`/drones/${study.id}/altitude`}>
              launch elevation and cruise heights
            </Link>
            . Cruise analysis covers 0 to 11,000 m above sea level.
          </p>
        }
      />
    </PanelSection>
  );
}
