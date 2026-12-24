import { useMemo } from "react";

import { LineChart, niceDomain } from "../../components/chart/LineChart";
import {
  ENVELOPE_FIELDS,
  flightEnvelope,
  type FlightEnvelope,
} from "../model/envelope";
import { toText, writeChoices } from "../model/fields";
import { LOAD_FACTOR } from "../model/spar";
import { useStudy } from "../state/StudyProvider";
import { Button } from "../ui/controls";
import { EntryRow } from "../ui/EntryRow";
import { PanelSection, StepFrame } from "../ui/StepFrame";
import { Unavailable } from "../ui/Unavailable";

/** Loads the aircraft can meet, by manoeuvre in ink and by gust in dashes. */
function EnvelopeChart({ envelope }: { envelope: FlightEnvelope }) {
  const { manoeuvreCurve, vaKmh, vcKmh, vdKmh, governingLimitG } = envelope;
  const manoeuvres = [
    ...manoeuvreCurve.map(({ speedKmh, upperN }) => [speedKmh, upperN]),
    ...[...manoeuvreCurve]
      .reverse()
      .map(({ speedKmh, lowerN }) => [speedKmh, lowerN]),
  ];
  const gusts = [
    [0, 1],
    [vcKmh, envelope.nGustVcPos],
    [vdKmh, envelope.nGustVdPos],
    [vdKmh, envelope.nGustVdNeg],
    [vcKmh, envelope.nGustVcNeg],
  ];
  const loads = [...manoeuvres, ...gusts].map(([, load]) => load);
  const y = niceDomain(Math.min(...loads), Math.max(...loads) * 1.1);
  return (
    <LineChart
      label={`Load factor against airspeed. The limit load is ${toText(governingLimitG, 2)} g, with manoeuvring speed at ${Math.round(vaKmh)}, cruise at ${Math.round(vcKmh)} and dive at ${Math.round(vdKmh)} kilometres per hour.`}
      x={niceDomain(0, vdKmh * 1.02)}
      y={y}
      xLabel="Equivalent airspeed, km/h"
      yLabel="Load factor, g"
      series={[]}
      behind={(scale) => {
        const outline = (at: number[][]) =>
          at.map(([v, n]) => `${scale.x(v)},${scale.y(n)}`).join(" ");
        const speeds: [string, number][] = [
          ["Manoeuvring", vaKmh],
          ["Cruise", vcKmh],
          ["Dive", vdKmh],
        ];
        return (
          <>
            <polygon
              points={outline(manoeuvres)}
              fill="#fdfcfa"
              stroke="#14171a"
              strokeWidth={3}
              strokeLinejoin="round"
            />
            <polygon
              points={outline(gusts)}
              fill="none"
              stroke="#5a6068"
              strokeWidth={2}
              strokeDasharray="8 5"
              strokeLinejoin="round"
            />
            <path d={`M${scale.x(0)} ${scale.y(0)}H${scale.x(vdKmh)}`} stroke="#8a8f96" />
            {speeds.map(([name, at], i) => (
              <g key={name}>
                <path
                  d={`M${scale.x(at)} ${scale.y(y[0])}V${scale.y(0)}`}
                  stroke="#5a6068"
                  strokeDasharray="3 5"
                />
                <text
                  x={scale.x(at) - 6}
                  y={scale.y(y[0]) - 8 - i * 22}
                  textAnchor="end"
                  stroke="#f1f0ec"
                  strokeWidth={5}
                  paintOrder="stroke"
                >
                  {name}
                </text>
              </g>
            ))}
            <text
              x={scale.x(vdKmh) + 12}
              y={scale.y(manoeuvreCurve[manoeuvreCurve.length - 1].upperN) + 5}
              fill="#14171a"
              fontWeight={600}
            >
              Manoeuvre
            </text>
            <text
              x={scale.x(vdKmh) + 12}
              y={scale.y(envelope.nGustVdPos) + 5}
              fontWeight={600}
            >
              Gust
            </text>
          </>
        );
      }}
    />
  );
}

export function EnvelopeStep() {
  const { study, update } = useStudy();
  const { draft } = study;
  const result = useMemo(() => flightEnvelope(draft), [draft]);
  const ok = result.status === "ok" ? result : null;

  return (
    <StepFrame
      step="envelope"
      title={
        ok
          ? `${ok.gustGoverns ? "Gusts set" : "Manoeuvres set"} the limit load`
          : "Envelope"
      }
      note={
        ok
          ? `The structure has to carry ${toText(ok.governingLimitG, 2)} g without damage and ${toText(ok.ultimateLoadFactor, 2)} g without breaking.`
          : undefined
      }
      beforeRail={
        ok?.warnings.length ? (
          <div className="flex flex-col gap-2 px-5 py-[18px]">
            {ok.warnings.map((warning) => (
              <p key={warning} className="m-0">
                {warning}
              </p>
            ))}
          </div>
        ) : undefined
      }
      summary={[
        {
          label: "Limit load",
          value: ok && `${toText(ok.governingLimitG, 2)} g`,
        },
        {
          label: "Ultimate load",
          value: ok && `${toText(ok.ultimateLoadFactor, 2)} g`,
        },
        { label: "Manoeuvring speed", value: ok && `${Math.round(ok.vaKmh)} km/h` },
        { label: "Dive speed", value: ok && `${Math.round(ok.vdKmh)} km/h` },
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
      {ok ? (
        <div className="flex flex-col gap-7">
          <EnvelopeChart envelope={ok} />

          <dl className="m-0 grid max-w-[860px] grid-cols-2 gap-x-8 gap-y-2 text-copy sm:grid-cols-3">
            <div>
              <dt className="text-small text-ink-muted">Stall speed</dt>
              <dd className="m-0 font-semibold text-ink">
                {toText(ok.vsKmh, 1)} km/h
              </dd>
            </div>
            <div>
              <dt className="text-small text-ink-muted">Inverted stall</dt>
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
              <dt className="text-small text-ink-muted">Lift slope</dt>
              <dd className="m-0 font-semibold text-ink">
                {toText(ok.liftSlopePerRad, 2)} /rad
              </dd>
            </div>
            <div>
              <dt className="text-small text-ink-muted">Gust mass ratio</dt>
              <dd className="m-0 font-semibold text-ink">
                {toText(ok.massRatioMu, 1)}
              </dd>
            </div>
          </dl>
        </div>
      ) : (
        <Unavailable>
          {result.status === "blocked" ? result.message : ""}
        </Unavailable>
      )}
    </StepFrame>
  );
}
