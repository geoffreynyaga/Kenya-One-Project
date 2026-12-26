/*
 * Airfoil picker.
 *
 * Sections are *generated*, not fetched: the 4- and 5-digit families are closed
 * form, so any valid designation works and there is no catalogue ceiling. Type
 * a designation the list does not offer and it is built anyway.
 *
 * The catalogue supplies tunnel data. The separate NeuralFoil analysis
 * predicts section coefficients locally and never changes the applied data.
 * Thin-airfoil theory has no stall, so it has no CL max; where a section has
 * measured coefficients the catalogue names the source, and where it does not
 * the picker says so rather than showing a number nobody measured.
 */
import { useDeferredValue, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { airfoilKeys, TunnelSection } from "../../api/airfoils";
import { getCalculationClient } from "../../api/client";
import { SectionAnalysis } from "../../components/airfoils/SectionAnalysis";
import { Panel } from "../../components/sheet/Panel";
import { QUIET_BUTTON } from "../../components/sheet/quietButton";
import { ValueRow } from "../../components/sheet/ValueRow";
import {
  isGeneratable,
  NacaSection,
  nacaSection,
  standardDesignations,
} from "../../domain/naca";

const nf = (value: number, digits = 4) => {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
};

function SectionPlot({ section }: { section: NacaSection }) {
  const { upperX, upperY, lowerX, lowerY, camberX, camberY } = section.coordinates;

  const outline = useMemo(() => {
    const pt = (x: number, y: number) =>
      `${(x * 100).toFixed(3)},${(-y * 100).toFixed(3)}`;
    const upper = upperX.map((x, i) => pt(x, upperY[i]));
    const lower = lowerX.map((x, i) => pt(x, lowerY[i])).reverse();
    return `M ${upper.join(" L ")} L ${lower.join(" L ")} Z`;
  }, [upperX, upperY, lowerX, lowerY]);

  const camber = useMemo(
    () =>
      `M ${camberX
        .map((x, i) => `${(x * 100).toFixed(3)},${(-camberY[i] * 100).toFixed(3)}`)
        .join(" L ")}`,
    [camberX, camberY]
  );

  return (
    <svg
      aria-label={`${section.name} outline`}
      className="block w-full text-ink"
      role="img"
      viewBox="-2 -16 104 28"
    >
      <path className="fill-studio-canvas" d={outline} stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      <path
        className="text-ink-faint"
        d="M 0 0 H 100"
        stroke="currentColor"
        vectorEffect="non-scaling-stroke"
      />
      {section.symmetric ? null : (
        <path
          className="text-ink-muted"
          d={camber}
          fill="none"
          stroke="currentColor"
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}

export interface AirfoilSelection {
  sectionLiftSlopePerDeg: number;
  zeroLiftAlphaDeg: number;
  sectionMomentSlope: number;
  thicknessToChord: number;
  maxThicknessStation: number;
  clmaxAtRe3M?: number;
  clmaxAtRe6M?: number;
}

const DESIGNATIONS = standardDesignations();

/** Why a designation cannot be drawn. */
const reasonAgainst = (term: string) => {
  try {
    nacaSection(term);
    return null;
  } catch (error) {
    return (error as Error).message;
  }
};

export default function AirfoilPicker({
  applied,
  onApply,
}: {
  /** Name of the airfoil the wing uses, once one was picked here. */
  applied: string | null;
  onApply: (selection: AirfoilSelection, name: string) => void;
}) {
  const [term, setTerm] = useState("");
  const [chosen, setChosen] = useState(() => applied?.replace(/^NACA\s*/i, "") ?? "");
  // The list is a few hundred rows, so keep typing responsive.
  const deferredTerm = useDeferredValue(term);

  /** Which sections have tunnel data. Optional: the picker works without it. */
  const catalog = useQuery({
    queryKey: airfoilKeys.catalog,
    queryFn: () => getCalculationClient().airfoilCatalog(),
    staleTime: Infinity,
    retry: false,
  });

  const measured = useMemo(() => {
    const map = new Map<string, TunnelSection>();
    (catalog.data ?? []).forEach((row) => map.set(row.designation, row));
    return map;
  }, [catalog.data]);

  const matches = useMemo(() => {
    const needle = deferredTerm.trim().replace(/^naca[\s-]*/i, "").toLowerCase();
    const rows = needle === ""
      ? DESIGNATIONS
      : DESIGNATIONS.filter((d) => d.includes(needle));
    // A designation the list does not carry is still generatable.
    if (needle !== "" && rows.length === 0 && isGeneratable(needle)) {
      return [needle];
    }
    return rows.slice(0, 400);
  }, [deferredTerm]);

  const section = useMemo(() => {
    try {
      return nacaSection(chosen);
    } catch {
      return null;
    }
  }, [chosen]);

  const tunnel = section ? measured.get(section.designation) : undefined;

  const typedButUnbuildable =
    term.trim() !== "" && matches.length === 0 && !isGeneratable(term);

  const apply = () => {
    if (!section) return;
    // Measurements beat theory wherever the catalogue has them.
    const clMaxAt = (re: number) =>
      tunnel?.reynolds.find((row) => Math.abs(row.reynolds - re) < 1)?.cl_max;
    onApply(
      {
        sectionLiftSlopePerDeg:
          tunnel?.lift_slope_per_deg ?? section.theory.liftSlopePerDeg,
        zeroLiftAlphaDeg:
          tunnel?.zero_lift_alpha_deg ?? section.theory.zeroLiftAlphaDeg,
        sectionMomentSlope: section.theory.momentCoefficientQuarterChord,
        thicknessToChord: section.thicknessToChord,
        maxThicknessStation: section.maxThicknessPosition,
        clmaxAtRe3M: clMaxAt(3e6),
        clmaxAtRe6M: clMaxAt(6e6),
      },
      section.name
    );
  };

  return (
    <Panel
      id="airfoil-catalogue"
      title="Airfoil"
      aside={applied ? `The wing uses ${applied}` : undefined}
      hint={{
        body: "Airfoils are drawn from their designation, so any valid 4- or 5-digit one works. The coefficients come from thin-airfoil theory, which has no stall and so gives no CL max.",
        cite: "Abbott & von Doenhoff, Theory of Wing Sections",
      }}
    >
      <div className="grid gap-x-8 gap-y-4 pt-1 md:grid-cols-[180px_minmax(0,1fr)]">
        <div className="min-w-0">
          <label className="sr-only" htmlFor="airfoil-search">
            Search or type a designation
          </label>
          <input
            autoComplete="off"
            className="min-h-[36px] w-full border-b border-dashed border-ink-muted bg-transparent text-copy text-ink outline-none placeholder:text-ink-muted focus-visible:border-solid focus-visible:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
            id="airfoil-search"
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Search, or type 4412"
            type="search"
            value={term}
          />
          <ul className="m-0 mt-2 max-h-[300px] list-none overflow-y-auto p-0">
            {matches.map((designation) => (
              <li key={designation}>
                <button
                  aria-pressed={designation === chosen}
                  className={`flex min-h-[32px] w-full items-center justify-between gap-2 rounded-md px-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink ${
                    designation === chosen
                      ? "bg-ink font-medium text-white"
                      : "text-ink-body hover:bg-studio-fill"
                  }`}
                  onClick={() => setChosen(designation)}
                  type="button"
                >
                  NACA {designation}
                  {measured.has(designation) ? (
                    <span className="text-small font-normal">Tested</span>
                  ) : null}
                </button>
              </li>
            ))}
            {typedButUnbuildable ? (
              <li className="px-2.5 py-2 text-small">{reasonAgainst(term)}</li>
            ) : null}
          </ul>
        </div>

        {section === null ? (
          <p className="m-0">Pick an airfoil from the list.</p>
        ) : (
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <h3 className="m-0 text-copy font-semibold text-ink">
                {section.name}
              </h3>
              <button className={QUIET_BUTTON} onClick={apply} type="button">
                Use this airfoil
              </button>
            </div>
            <SectionPlot section={section} />
            <dl className="m-0 mt-2 grid gap-x-8 xl:grid-cols-2">
              <ValueRow
                hint={{ body: "Maximum thickness over chord, exact from the designation." }}
                id="af-tc"
                label="Thickness ratio"
                value={nf(section.thicknessToChord, 3)}
              />
              <ValueRow
                hint={{ body: "Where along the chord the airfoil is thickest. The drag form factor asks for it." }}
                id="af-xcm"
                label="Thickest point"
                value={nf(section.maxThicknessPosition, 3)}
              />
              <ValueRow
                hint={{ body: "Maximum camber over chord, and where along the chord it sits." }}
                id="af-camber"
                label="Camber"
                value={
                  section.symmetric
                    ? "None"
                    : `${nf(section.maxCamber, 3)} at ${nf(section.maxCamberPosition, 2)}`
                }
              />
              {section.designLiftCoefficient === null ? null : (
                <ValueRow
                  hint={{ body: "Design lift coefficient, from the first digit of a 5-digit designation." }}
                  id="af-designcl"
                  label="Design lift coefficient"
                  value={nf(section.designLiftCoefficient, 2)}
                />
              )}
              <ValueRow
                hint={{
                  body: "Angle of attack at which the airfoil makes no lift, by thin-airfoil theory over the camber line.",
                  cite: "Thin-airfoil theory, which reads slightly high",
                }}
                id="af-azl"
                label="Zero-lift angle"
                value={`${nf(section.theory.zeroLiftAlphaDeg, 2)}°`}
              />
              <ValueRow
                hint={{ body: "Pitching moment about the quarter chord. The 230 mean line is near zero, which is why it was used so widely." }}
                id="af-cm"
                label="Pitching moment"
                value={nf(section.theory.momentCoefficientQuarterChord, 4)}
              />
              <ValueRow
                hint={{ body: "Thin-airfoil theory gives 2π per radian for every airfoil." }}
                id="af-cla"
                label="Lift slope"
                value={`${nf(section.theory.liftSlopePerDeg, 4)} per degree`}
              />
              {tunnel?.reynolds.map((row) => (
                <ValueRow
                  hint={{
                    body: `Measured maximum lift at Reynolds ${nf(row.reynolds / 1e6, 0)} million. Theory cannot give this.`,
                    cite: tunnel.source,
                  }}
                  id={`af-clmax-${row.reynolds}`}
                  key={row.reynolds}
                  label={`CL max at Reynolds ${nf(row.reynolds / 1e6, 0)} million`}
                  value={nf(row.cl_max, 2)}
                />
              ))}
            </dl>
            <p className="m-0 mt-2 text-small text-ink-muted">
              {tunnel
                ? (tunnel.warnings[0] ??
                  `Measured coefficients from ${tunnel.source}.`)
                : "No wind tunnel data for this airfoil, so there is no CL max. Read one from a tunnel report before sizing on it."}
            </p>
            <SectionAnalysis designation={section.designation} />
          </div>
        )}
      </div>
    </Panel>
  );
}
