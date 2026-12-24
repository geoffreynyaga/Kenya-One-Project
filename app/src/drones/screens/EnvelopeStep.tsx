import { useMemo } from "react";

import { ENVELOPE_FIELDS, flightEnvelope } from "../model/envelope";
import { toText, writeChoices } from "../model/fields";
import { LOAD_FACTOR } from "../model/spar";
import { useStudy } from "../state/StudyProvider";
import { Button, Notice } from "../ui/controls";
import { EntryRow } from "../ui/EntryRow";
import { PanelSection, StepFrame } from "../ui/StepFrame";

const WIDTH = 620;
const HEIGHT = 290;
const PAD = { top: 22, right: 24, bottom: 42, left: 54 };

export function EnvelopeStep() {
  const { study, update } = useStudy();
  const { draft } = study;
  const result = useMemo(() => flightEnvelope(draft), [draft]);
  const ok = result.status === "ok" ? result : null;

  const plot = useMemo(() => {
    if (!ok) return null;
    const maxV = Math.max(ok.vdKmh * 1.08, 20);
    const maxN = Math.max(ok.governingLimitG * 1.15, 4.5);
    const minN = Math.min(ok.nLimitNeg * 1.25, ok.nGustVcNeg * 1.15, ok.nGustVdNeg * 1.15, -2);
    const plotW = WIDTH - PAD.left - PAD.right;
    const plotH = HEIGHT - PAD.top - PAD.bottom;
    const xOf = (v: number) => PAD.left + (v / maxV) * plotW;
    const yOf = (n: number) => PAD.top + ((maxN - n) / (maxN - minN)) * plotH;

    const upper = ok.manoeuvreCurve
      .map((p) => `${xOf(p.speedKmh).toFixed(1)},${yOf(p.upperN).toFixed(1)}`)
      .join(" ");
    const lower = ok.manoeuvreCurve
      .map((p) => `${xOf(p.speedKmh).toFixed(1)},${yOf(p.lowerN).toFixed(1)}`)
      .join(" ");
    const last = ok.manoeuvreCurve[ok.manoeuvreCurve.length - 1];

    const speedMarkers = (
      [
        ["VS", ok.vsKmh],
        ["VA", ok.vaKmh],
        ["VC", ok.vcKmh],
        ["VD", ok.vdKmh],
      ] as [string, number][]
    )
      .map(([label, v]) => ({ label, x: xOf(v) }))
      .sort((a, b) => a.x - b.x)
      .reduce<Array<{ label: string; x: number; y: number }>>(
        (placed, marker) => {
          const prev = placed[placed.length - 1];
          const close = prev && marker.x - prev.x < 28;
          const y =
            close && prev.y === PAD.top + 11 ? PAD.top + 24 : PAD.top + 11;
          placed.push({ ...marker, y });
          return placed;
        },
        []
      );

    return {
      maxV,
      maxN,
      minN,
      plotW,
      plotH,
      xOf,
      yOf,
      upper,
      lower,
      last,
      speedMarkers,
    };
  }, [ok]);

  return (
    <StepFrame
      step="envelope"
      title="Envelope"
      alerts={
        ok && ok.warnings.length ? (
          <div className="flex flex-col gap-2 p-3">
            {ok.warnings.map((warning) => (
              <Notice key={warning}>{warning}</Notice>
            ))}
          </div>
        ) : undefined
      }
      summary={[
        {
          label: "Governing limit load",
          value: ok && `${toText(ok.governingLimitG, 2)} g`,
        },
        {
          label: "Ultimate load (1.5×)",
          value: ok && `${toText(ok.ultimateLoadFactor, 2)} g`,
        },
        { label: "Manoeuvring VA", value: ok && `${Math.round(ok.vaKmh)} km/h` },
        { label: "Dive speed VD", value: ok && `${Math.round(ok.vdKmh)} km/h` },
      ]}
      rail={ENVELOPE_FIELDS.map((field) => (
        <EntryRow key={field.id} field={field} />
      ))}
      after={
        ok ? (
          <PanelSection
            title="Apply to wing spar"
            hint={{
              label: "Apply to wing spar",
              body: "Copies the governing limit load factor (maximum of manoeuvre and Pratt gust envelope) into the wing spar design load factor on Equipment.",
              cite: "Raymer, Aircraft Design, 6th ed., §14.3; Keane et al., §11.3",
            }}
          >
            <Button
              primary
              onClick={() =>
                update((prev) => ({
                  ...prev,
                  draft: writeChoices(prev.draft, {
                    [LOAD_FACTOR.id]: toText(ok.governingLimitG, 2),
                  }),
                }))
              }
            >
              Use {toText(ok.governingLimitG, 2)} g for wing spar
            </Button>
          </PanelSection>
        ) : undefined
      }
    >
      {ok && plot ? (
        <div className="flex flex-col gap-7">
          <figure className="m-0 max-w-[860px]">
            <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-4">
              <span className="text-lead font-semibold text-ink">
                Manoeuvre and gust V–n envelope
              </span>
              <span className="text-small text-ink-muted">
                Solid: manoeuvre · Dashed red: Pratt gust lines (Kg ={" "}
                {ok.gustAlleviationKg.toFixed(2)})
              </span>
            </figcaption>
            <svg
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              role="img"
              aria-label="Manoeuvre and gust V-n flight envelope"
              className="block w-full"
            >
              {[-2, 0, 1, 2, 4, 6]
                .filter((t) => t >= plot.minN && t <= plot.maxN)
                .map((tick) => {
                  const y = plot.yOf(tick);
                  return (
                    <g key={tick}>
                      <line
                        x1={PAD.left}
                        x2={WIDTH - PAD.right}
                        y1={y}
                        y2={y}
                        stroke="currentColor"
                        strokeOpacity={tick === 0 ? 0.3 : 0.1}
                      />
                      <text
                        x={PAD.left - 8}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-ink-muted text-[11px]"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}

              {[0, 0.25, 0.5, 0.75, 1].map((share) => {
                const v = share * plot.maxV;
                return (
                  <text
                    key={share}
                    x={plot.xOf(v)}
                    y={HEIGHT - 18}
                    textAnchor="middle"
                    className="fill-ink-muted text-[11px]"
                  >
                    {Math.round(v)}
                  </text>
                );
              })}

              <line
                x1={PAD.left}
                x2={PAD.left}
                y1={PAD.top}
                y2={HEIGHT - PAD.bottom}
                stroke="currentColor"
                strokeOpacity={0.25}
              />

              {plot.speedMarkers.map(({ label, x, y }) => (
                <g key={label}>
                  <line
                    x1={x}
                    x2={x}
                    y1={PAD.top}
                    y2={HEIGHT - PAD.bottom}
                    stroke="currentColor"
                    strokeDasharray="2 4"
                    strokeOpacity={0.25}
                  />
                  <text
                    x={x + 3}
                    y={y}
                    className="fill-ink-muted text-[10px]"
                  >
                    {label}
                  </text>
                </g>
              ))}

              {/* Gust envelope polygon (0,1 -> VC,nGustVc+ -> VD,nGustVd+ -> VD,nGustVd- -> VC,nGustVc- -> 0,1) */}
              <polyline
                fill="none"
                stroke="#e8452b"
                strokeWidth={1.6}
                strokeDasharray="5 3"
                points={[
                  `${plot.xOf(0)},${plot.yOf(1)}`,
                  `${plot.xOf(ok.vcKmh)},${plot.yOf(ok.nGustVcPos)}`,
                  `${plot.xOf(ok.vdKmh)},${plot.yOf(ok.nGustVdPos)}`,
                  `${plot.xOf(ok.vdKmh)},${plot.yOf(ok.nGustVdNeg)}`,
                  `${plot.xOf(ok.vcKmh)},${plot.yOf(ok.nGustVcNeg)}`,
                  `${plot.xOf(0)},${plot.yOf(1)}`,
                ].join(" ")}
              />

              <polyline
                fill="none"
                stroke="#14171a"
                strokeWidth={2}
                points={plot.upper}
              />
              <polyline
                fill="none"
                stroke="#14171a"
                strokeWidth={2}
                points={plot.lower}
              />
              <line
                x1={plot.xOf(plot.last.speedKmh)}
                x2={plot.xOf(plot.last.speedKmh)}
                y1={plot.yOf(plot.last.upperN)}
                y2={plot.yOf(plot.last.lowerN)}
                stroke="#14171a"
                strokeWidth={2}
              />

              <text
                x={PAD.left + plot.plotW / 2}
                y={HEIGHT - 2}
                textAnchor="middle"
                className="fill-ink-muted text-[11px]"
              >
                Equivalent airspeed (km/h)
              </text>
              <text
                x={14}
                y={PAD.top + plot.plotH / 2}
                textAnchor="middle"
                transform={`rotate(-90 14 ${PAD.top + plot.plotH / 2})`}
                className="fill-ink-muted text-[11px]"
              >
                Load factor n (g)
              </text>
            </svg>
          </figure>

          <dl className="m-0 grid max-w-[860px] grid-cols-2 gap-x-8 gap-y-2 text-copy sm:grid-cols-3">
            <div>
              <dt className="text-small text-ink-muted">Stall speed VS</dt>
              <dd className="m-0 font-semibold text-ink">
                {toText(ok.vsKmh, 1)} km/h
              </dd>
            </div>
            <div>
              <dt className="text-small text-ink-muted">Inverted stall VS1</dt>
              <dd className="m-0 font-semibold text-ink">
                {toText(ok.vsNegKmh, 1)} km/h
              </dd>
            </div>
            <div>
              <dt className="text-small text-ink-muted">Cruise gust load</dt>
              <dd className="m-0 font-semibold text-ink">
                +{toText(ok.nGustVcPos, 2)} / {toText(ok.nGustVcNeg, 2)} g
              </dd>
            </div>
            <div>
              <dt className="text-small text-ink-muted">Dive gust load</dt>
              <dd className="m-0 font-semibold text-ink">
                +{toText(ok.nGustVdPos, 2)} / {toText(ok.nGustVdNeg, 2)} g
              </dd>
            </div>
            <div>
              <dt className="text-small text-ink-muted">Lift slope CLα</dt>
              <dd className="m-0 font-semibold text-ink">
                {toText(ok.liftSlopePerRad, 2)} /rad
              </dd>
            </div>
            <div>
              <dt className="text-small text-ink-muted">Mass ratio μg</dt>
              <dd className="m-0 font-semibold text-ink">
                {toText(ok.massRatioMu, 1)}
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
