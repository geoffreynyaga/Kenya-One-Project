import { useId, useState } from "react";
import { skipToken, useQuery } from "@tanstack/react-query";

import { getCalculationClient } from "../../api/client";
import {
  NEURALFOIL_VERSION,
  sectionAnalysisSchema,
  type SectionPoint,
} from "../../api/neuralfoil";
import license from "../../../packages/neuralfoil/LICENSE.txt?raw";
import { Hint } from "../sheet/Hint";
import { SectionCurve } from "./SectionCurve";

const source =
  "Peter Sharpe, NeuralFoil 0.4.3, small model. See Valid Range and Accuracy in the NeuralFoil documentation.";
const fields = {
  reynolds: [
    "Reynolds number",
    "Section Reynolds number based on local chord. Most training cases range from 1,000 to 100 million.",
  ],
  mach: [
    "Mach number",
    "Airspeed divided by the local speed of sound. The training data covers Mach numbers up to 0.7.",
  ],
  nCrit: [
    "Ncrit",
    "Critical amplification factor for natural transition. The XFOIL manual suggests 9 for an average wind tunnel and 10 to 12 for a clean one.",
  ],
  alphaDeg: [
    "Angle of attack [°]",
    "Angle between the section chord and the airflow. Training covers approximately −40° to 40°.",
  ],
  endDeg: [
    "End angle [°]",
    "Optional. Enter a higher angle to compare 41 evenly spaced predictions, including both endpoints.",
  ],
} as const;
const outputs = {
  cl: [
    "Lift coefficient",
    "Section lift per unit span divided by dynamic pressure and chord.",
  ],
  cd: [
    "Drag coefficient",
    "Section profile drag per unit span divided by dynamic pressure and chord. Induced drag is excluded.",
  ],
  cm: [
    "Moment coefficient",
    "Moment coefficient about the quarter chord. A positive value pitches the nose up.",
  ],
  upperTransition: [
    "Upper transition",
    "Predicted position where upper surface flow becomes turbulent, as a percentage of chord from the leading edge.",
  ],
  lowerTransition: [
    "Lower transition",
    "Predicted position where lower surface flow becomes turbulent, as a percentage of chord from the leading edge.",
  ],
  confidence: [
    "Model confidence",
    "A score between 0 and 1. Lower scores flag sensitive or unfamiliar inputs. This score does not measure the probability of a correct answer.",
  ],
} as const;

interface Props {
  designation: string | null;
  /** Supplied by the drone workspace only. A null value means unresolved cruise conditions. */
  cruise?: {
    rootRe: number;
    macRe: number;
    tipRe: number;
    mach: number;
    altitudeM: number;
  } | null;
  missingCruise?: React.ReactNode;
}

export function SectionAnalysis({ designation, cruise, missingCruise }: Props) {
  const id = useId();
  const [station, setStation] = useState<
    "custom" | "rootRe" | "macRe" | "tipRe"
  >("custom");
  const [inputs, setInputs] = useState({
    reynolds: "",
    mach: "",
    nCrit: "",
    alphaDeg: "",
    endDeg: "",
  });
  const [open, setOpen] = useState(false);
  const custom = station === "custom";
  const parsed = sectionAnalysisSchema.safeParse({
    ...inputs,
    designation,
    reynolds: custom ? inputs.reynolds : cruise?.[station],
    mach: custom ? inputs.mach : cruise?.mach,
    endDeg: inputs.endDeg.trim() || undefined,
  });
  const request = parsed.data;
  const query = useQuery({
    queryKey: ["section-analysis", NEURALFOIL_VERSION, request],
    queryFn: request
      ? () => getCalculationClient().sectionAnalysis(request)
      : skipToken,
    enabled: open && !!request,
    networkMode: "always",
    retry: false,
    staleTime: Infinity,
  });
  return (
    <details
      className="mt-4 text-small text-ink"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer py-2 text-copy font-semibold focus-visible:outline-2">
        NeuralFoil section analysis
      </summary>
      {open && (
        <>
          <p className="m-0 mb-2 text-ink-muted">
            2D estimates with natural transition on both surfaces. These leave
            the wing design and measured stall limits unchanged.
          </p>
          {!designation ? (
            <p className="text-accent-dark">
              Select or enter a NACA section above to run an analysis.
            </p>
          ) : (
            <>
              {cruise !== undefined && (
                <>
                  <label
                    htmlFor={id + "-station"}
                    className="block font-medium"
                  >
                    Flow conditions
                  </label>
                  <select
                    id={id + "-station"}
                    className="mt-1 mb-2 min-h-8 w-full rounded-md bg-studio-fill px-2 focus-visible:outline-2"
                    value={station}
                    onChange={(e) =>
                      setStation(e.target.value as typeof station)
                    }
                  >
                    <option value="custom">Enter Reynolds and Mach</option>
                    <option value="rootRe">Cruise at the root</option>
                    <option value="macRe">Cruise at the mean chord</option>
                    <option value="tipRe">Cruise at the tip</option>
                  </select>
                  {!custom &&
                    (cruise ? (
                      <p className="m-0 mb-2 text-ink-muted">
                        Using the highest cruise leg at{" "}
                        {cruise.altitudeM.toFixed(0)} m above sea level.
                      </p>
                    ) : (
                      missingCruise
                    ))}
                </>
              )}
              <div className="grid gap-x-6 gap-y-1 [grid-template-columns:repeat(auto-fit,minmax(min(100%,244px),1fr))]">
                {(Object.keys(fields) as (keyof typeof fields)[]).map((key) => {
                  if (!custom && (key === "reynolds" || key === "mach"))
                    return null;
                  const [label, body] = fields[key];
                  const inputId = id + key;
                  const error = parsed.error?.issues.find(
                    (issue) => issue.path[0] === key
                  );
                  return (
                    <div key={key}>
                      <div className="flex min-h-8 items-center gap-1">
                        <label className="grow" htmlFor={inputId}>
                          {label}
                        </label>
                        <Hint
                          inputId={inputId}
                          spec={{
                            label,
                            body,
                            cite: source,
                          }}
                        />
                        <input
                          id={inputId}
                          type="text"
                          inputMode="decimal"
                          autoComplete="off"
                          className={`w-[38%] min-h-8 border-b border-dashed bg-transparent text-right tabular-nums focus-visible:outline-2 ${error ? "border-accent text-accent-dark placeholder:text-accent-dark" : "border-ink-muted"}`}
                          value={inputs[key]}
                          placeholder={
                            key === "endDeg" ? "Optional" : "Not set"
                          }
                          aria-invalid={!!error}
                          aria-describedby={
                            error && inputs[key].trim()
                              ? inputId + "-error"
                              : undefined
                          }
                          onChange={(e) =>
                            setInputs({
                              ...inputs,
                              [key]: e.target.value,
                            })
                          }
                        />
                      </div>
                      {error && inputs[key].trim() && (
                        <p
                          id={inputId + "-error"}
                          className="m-0 text-accent-dark"
                        >
                          {error.message}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
              {!custom &&
                cruise &&
                parsed.error?.issues
                  .filter(
                    (i) => i.path[0] === "mach" || i.path[0] === "reynolds"
                  )
                  .map((issue) => (
                    <p key={issue.message} className="text-accent-dark">
                      {issue.message}
                    </p>
                  ))}
              {request && (
                <>
                  {(request.reynolds < 1e3 || request.reynolds > 1e8) && (
                    <p className="text-accent-dark">
                      This Reynolds number is outside most training cases. Check
                      these estimates independently.
                    </p>
                  )}
                  {query.isPending && (
                    <p role="status">Calculating section coefficients…</p>
                  )}
                  {query.isError && (
                    <p role="alert" className="text-accent-dark">
                      The section calculation failed. Check the section and flow
                      conditions.{" "}
                      <button
                        type="button"
                        className="underline"
                        onClick={() => void query.refetch()}
                      >
                        Retry
                      </button>
                    </p>
                  )}
                  {query.isSuccess && (
                    <Readout
                      key={JSON.stringify(request)}
                      points={query.data}
                      id={id}
                    />
                  )}
                </>
              )}
            </>
          )}
          <details className="mt-2 text-ink-muted">
            <summary className="cursor-pointer py-1">
              NeuralFoil {NEURALFOIL_VERSION} · MIT license
            </summary>
            <p className="whitespace-pre-wrap break-words">{license}</p>
          </details>
        </>
      )}
    </details>
  );
}

function Readout({ points, id }: { points: SectionPoint[]; id: string }) {
  const [index, setIndex] = useState(0);
  const sample = points[index];
  return (
    <div className="mt-3">
      {points.length > 1 && (
        <SectionCurve points={points} index={index} onChange={setIndex} />
      )}
      <dl className="m-0 grid gap-x-6 gap-y-1 [grid-template-columns:repeat(auto-fit,minmax(min(100%,244px),1fr))]">
        {(Object.keys(outputs) as (keyof typeof outputs)[]).map((key) => {
          const [label, body] = outputs[key];
          const value =
            key === "upperTransition" || key === "lowerTransition"
              ? (sample[key] * 100).toFixed(1) + "%"
              : sample[key].toFixed(key === "cd" ? 5 : 4);
          return (
            <div
              className="flex items-center justify-between gap-2 px-2 py-1 shadow-carried"
              key={key}
            >
              <dt className="flex items-center gap-1">
                {label}
                <Hint inputId={id + key} spec={{ label, body, cite: source }} />
              </dt>
              <dd className="m-0 font-medium tabular-nums">{value}</dd>
            </div>
          );
        })}
      </dl>
      <p className="mb-0 mt-2 text-ink-muted">
        Lower confidence flags sensitive or unfamiliar conditions. Verify
        estimates near stall independently.
      </p>
    </div>
  );
}
