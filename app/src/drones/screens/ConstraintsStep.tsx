import { useMemo } from "react";

import {
  CONSTRAINT_FIELDS,
  constraintAnalysis,
} from "../model/constraints";
import { toText } from "../model/fields";
import { useStudy } from "../state/StudyProvider";
import { Notice } from "../ui/controls";
import { EntryRow } from "../ui/EntryRow";
import { StepFrame } from "../ui/StepFrame";

const WIDTH = 640;
const HEIGHT = 290;
const PAD = { top: 22, right: 24, bottom: 42, left: 60 };

const CURVES = [
  { key: "cruiseWPerKg", label: "Cruise", color: "#14171a", dash: "" },
  { key: "climbWPerKg", label: "Climb", color: "#2563eb", dash: "" },
  { key: "turnWPerKg", label: "Turn", color: "#d97706", dash: "5 3" },
  { key: "ceilingWPerKg", label: "Ceiling", color: "#059669", dash: "2 3" },
] as const;

export function ConstraintsStep() {
  const { draft } = useStudy().study;
  const result = useMemo(() => constraintAnalysis(draft), [draft]);
  const ok = result.status === "ok" ? result : null;

  const plot = useMemo(() => {
    if (!ok || ok.points.length < 2) return null;
    const minX = ok.points[0].wingLoadingKgM2;
    const maxX = ok.points[ok.points.length - 1].wingLoadingKgM2;
    const capY = Math.max(
      ok.requiredAtDesign.bindingWPerKg * 2.4,
      (ok.availableWPerKg ?? 0) * 1.2,
      80
    );
    const maxY = Math.min(
      capY,
      Math.max(
        ...ok.points.map((p) => p.envelopeWPerKg),
        ok.availableWPerKg ?? 0
      ) * 1.1
    );
    const plotW = WIDTH - PAD.left - PAD.right;
    const plotH = HEIGHT - PAD.top - PAD.bottom;
    const xOf = (ws: number) => PAD.left + ((ws - minX) / (maxX - minX)) * plotW;
    const yOf = (wkg: number) =>
      PAD.top + plotH - (Math.min(wkg, maxY) / maxY) * plotH;

    return { minX, maxX, maxY, plotW, plotH, xOf, yOf };
  }, [ok]);

  return (
    <StepFrame
      step="constraints"
      title="Constraints"
      alerts={
        ok && !ok.stallSatisfied ? (
          <div className="p-3">
            <Notice>
              Wing loading ({toText(ok.currentWingLoadingKgM2, 1)} kg/m²) exceeds
              the stall limit ({toText(ok.stallLimitKgM2, 1)} kg/m²).
            </Notice>
          </div>
        ) : undefined
      }
      summary={[
        {
          label: "Wing loading",
          value: ok && `${toText(ok.currentWingLoadingKgM2, 1)} kg/m²`,
        },
        {
          label: "Stall limit",
          value: ok && `${toText(ok.stallLimitKgM2, 1)} kg/m²`,
        },
        {
          label: "Binding demand",
          value:
            ok &&
            `${Math.round(ok.requiredAtDesign.bindingWPerKg)} W/kg (${ok.requiredAtDesign.bindingLabel})`,
        },
        ...(ok?.availableWPerKg !== null && ok?.availableWPerKg !== undefined
          ? [
              {
                label: "Installed pack limit",
                value: `${Math.round(ok.availableWPerKg)} W/kg`,
              },
            ]
          : []),
      ]}
      rail={CONSTRAINT_FIELDS.map((field) => (
        <EntryRow key={field.id} field={field} />
      ))}
    >
      {ok && plot ? (
        <div className="flex flex-col gap-7">
          <figure className="m-0 max-w-[880px]">
            <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-4">
              <span className="text-lead font-semibold text-ink">
                Power-to-mass against wing loading
              </span>
              <span className="flex flex-wrap gap-3 text-small text-ink-muted">
                {CURVES.map((c) => (
                  <span key={c.key} className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ background: c.color }}
                    />
                    {c.label}
                  </span>
                ))}
              </span>
            </figcaption>
            <svg
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              role="img"
              aria-label="Constraint diagram of required electrical power per kilogram versus wing loading"
              className="block w-full"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((share) => {
                const tick = share * plot.maxY;
                const y = plot.yOf(tick);
                return (
                  <g key={share}>
                    <line
                      x1={PAD.left}
                      x2={WIDTH - PAD.right}
                      y1={y}
                      y2={y}
                      stroke="currentColor"
                      strokeOpacity={0.1}
                    />
                    <text
                      x={PAD.left - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-ink-muted text-[11px]"
                    >
                      {Math.round(tick)}
                    </text>
                  </g>
                );
              })}

              {[0, 0.25, 0.5, 0.75, 1].map((share) => {
                const ws = plot.minX + share * (plot.maxX - plot.minX);
                return (
                  <text
                    key={share}
                    x={plot.xOf(ws)}
                    y={HEIGHT - 18}
                    textAnchor="middle"
                    className="fill-ink-muted text-[11px]"
                  >
                    {toText(ws, 1)}
                  </text>
                );
              })}

              <line
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={HEIGHT - PAD.bottom}
                y2={HEIGHT - PAD.bottom}
                stroke="currentColor"
                strokeOpacity={0.25}
              />
              <line
                x1={PAD.left}
                x2={PAD.left}
                y1={PAD.top}
                y2={HEIGHT - PAD.bottom}
                stroke="currentColor"
                strokeOpacity={0.25}
              />

              {ok.stallLimitKgM2 >= plot.minX && ok.stallLimitKgM2 <= plot.maxX ? (
                <g>
                  <rect
                    x={plot.xOf(ok.stallLimitKgM2)}
                    y={PAD.top}
                    width={WIDTH - PAD.right - plot.xOf(ok.stallLimitKgM2)}
                    height={plot.plotH}
                    fill="#e8452b"
                    fillOpacity={0.07}
                  />
                  <line
                    x1={plot.xOf(ok.stallLimitKgM2)}
                    x2={plot.xOf(ok.stallLimitKgM2)}
                    y1={PAD.top}
                    y2={HEIGHT - PAD.bottom}
                    stroke="#e8452b"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                  />
                  <text
                    x={plot.xOf(ok.stallLimitKgM2) - 6}
                    y={PAD.top + 12}
                    textAnchor="end"
                    className="fill-accent-dark text-[11px]"
                  >
                    Stall limit
                  </text>
                </g>
              ) : null}

              {CURVES.map((curve) => (
                <polyline
                  key={curve.key}
                  fill="none"
                  stroke={curve.color}
                  strokeWidth={1.8}
                  strokeDasharray={curve.dash || undefined}
                  points={ok.points
                    .map(
                      (p) =>
                        `${plot.xOf(p.wingLoadingKgM2).toFixed(1)},${plot.yOf(p[curve.key]).toFixed(1)}`
                    )
                    .join(" ")}
                />
              ))}

              <circle
                cx={plot.xOf(ok.currentWingLoadingKgM2)}
                cy={plot.yOf(ok.requiredAtDesign.bindingWPerKg)}
                r={5}
                fill="#e8452b"
              />
              <text
                x={Math.min(
                  plot.xOf(ok.currentWingLoadingKgM2) + 8,
                  WIDTH - PAD.right - 110
                )}
                y={Math.max(
                  plot.yOf(ok.requiredAtDesign.bindingWPerKg) - 8,
                  PAD.top + 14
                )}
                className="fill-ink text-[12px] font-medium"
              >
                Design ({toText(ok.currentWingLoadingKgM2, 1)} kg/m²)
              </text>

              <text
                x={PAD.left + plot.plotW / 2}
                y={HEIGHT - 2}
                textAnchor="middle"
                className="fill-ink-muted text-[11px]"
              >
                Wing loading m/S (kg/m²)
              </text>
              <text
                x={14}
                y={PAD.top + plot.plotH / 2}
                textAnchor="middle"
                transform={`rotate(-90 14 ${PAD.top + plot.plotH / 2})`}
                className="fill-ink-muted text-[11px]"
              >
                Required electrical power (W/kg)
              </text>
            </svg>
          </figure>

          <dl className="m-0 grid max-w-[860px] grid-cols-2 gap-x-8 gap-y-2 text-copy sm:grid-cols-4">
            <div>
              <dt className="text-small text-ink-muted">Cruise demand</dt>
              <dd className="m-0 font-semibold text-ink">
                {Math.round(ok.requiredAtDesign.cruiseWPerKg)} W/kg
              </dd>
            </div>
            <div>
              <dt className="text-small text-ink-muted">Climb demand</dt>
              <dd className="m-0 font-semibold text-ink">
                {Math.round(ok.requiredAtDesign.climbWPerKg)} W/kg
              </dd>
            </div>
            <div>
              <dt className="text-small text-ink-muted">Sustained turn</dt>
              <dd className="m-0 font-semibold text-ink">
                {Math.round(ok.requiredAtDesign.turnWPerKg)} W/kg
              </dd>
            </div>
            <div>
              <dt className="text-small text-ink-muted">Service ceiling</dt>
              <dd className="m-0 font-semibold text-ink">
                {Math.round(ok.requiredAtDesign.ceilingWPerKg)} W/kg
              </dd>
            </div>
          </dl>
        </div>
      ) : (
        <Notice>{result.status === "blocked" ? result.message : ""}</Notice>
      )}
    </StepFrame>
  );
}
