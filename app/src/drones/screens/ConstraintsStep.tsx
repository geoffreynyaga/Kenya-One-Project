import { useMemo } from "react";

import {
  LineChart,
  niceDomain,
  type Point,
} from "../../components/chart/LineChart";
import { CONSTRAINT_FIELDS, constraintAnalysis } from "../model/constraints";
import { toText } from "../model/fields";
import { useStudy } from "../state/StudyProvider";
import { Notice } from "../ui/controls";
import { EntryRow } from "../ui/EntryRow";
import { PanelSection, StepFrame } from "../ui/StepFrame";
import { Unavailable } from "../ui/Unavailable";

/** Hue is spent here alone, because four requirements cross on one chart. */
const CURVES = [
  { key: "climbWPerKg", label: "Climb", name: "Climb", color: "#3662e3" },
  {
    key: "turnWPerKg",
    label: "Turn",
    name: "Sustained turn",
    color: "#a85f17",
    dash: "10 7",
  },
  { key: "cruiseWPerKg", label: "Cruise", name: "Cruise", color: "#14171a" },
  {
    key: "ceilingWPerKg",
    label: "Ceiling",
    name: "Service ceiling",
    color: "#2f7a56",
    dash: "2 6",
  },
] as const;

/** Wing loading this close under the stall limit has no useful margin. */
const AT_LIMIT = 0.99;

const loading = (value: number) => `${toText(value, 1)} kg/m²`;
const power = (value: number) => `${Math.round(value)} W/kg`;

export function ConstraintsStep() {
  const { draft } = useStudy().study;
  const result = useMemo(() => constraintAnalysis(draft), [draft]);
  const ok = result.status === "ok" ? result : null;
  const rows = ok
    ? CURVES.map((curve) => ({
        ...curve,
        need: ok.requiredAtDesign[curve.key],
      })).sort((a, b) => b.need - a.need)
    : [];
  const [most] = rows;
  const atLimit =
    ok && ok.currentWingLoadingKgM2 >= ok.stallLimitKgM2 * AT_LIMIT;
  const full = ok?.availableWPerKg ?? most?.need;

  let note;
  if (ok?.stallSatisfied)
    note = atLimit
      ? "The wing is loaded right up to the stall limit, so there is no margin left on wing area."
      : `The wing could carry ${loading(ok.stallLimitKgM2 - ok.currentWingLoadingKgM2)} more before it stalls too fast to launch.`;

  return (
    <StepFrame
      step="constraints"
      title={
        ok
          ? `${most.name} sets the power this wing needs`
          : "Constraints"
      }
      note={note}
      alerts={
        ok && !ok.stallSatisfied ? (
          <Notice>
            Wing loading is {loading(ok.currentWingLoadingKgM2)}, past the stall
            limit of {loading(ok.stallLimitKgM2)}. Add wing area or launch
            faster.
          </Notice>
        ) : undefined
      }
      summary={[
        {
          label: "Wing loading",
          value: ok && loading(ok.currentWingLoadingKgM2),
        },
        {
          label: "Stall limit",
          value: ok && loading(ok.stallLimitKgM2),
          over: Boolean(atLimit),
        },
      ]}
      rail={CONSTRAINT_FIELDS.map((field) => (
        <EntryRow key={field.id} field={field} />
      ))}
      beforeRail={
        ok && full ? (
          <PanelSection title="Power needed at this wing loading">
            <dl className="m-0">
              {rows.map(({ key, name, need, color }) => (
                <div
                  key={key}
                  className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-[5px] py-[9px]"
                >
                  <dt className={key === most.key ? "font-semibold" : ""}>
                    {name}
                  </dt>
                  <dd className="m-0 font-semibold text-ink">{power(need)}</dd>
                  <div
                    aria-hidden="true"
                    className="col-span-2 h-1.5 overflow-hidden rounded-full bg-studio-fill"
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(1, need / full) * 100}%`,
                        background: color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </dl>
            <p className="m-0 mt-2">
              Full bar is{" "}
              {ok.availableWPerKg === null
                ? "the largest of these needs."
                : `${ok.source === "shaft" ? "the rated engine power at sea level" : "the installed pack limit"}, ${power(ok.availableWPerKg)}.`}
            </p>
          </PanelSection>
        ) : null
      }
    >
      {ok ? (
        <LineChart
          label={`Power needed against wing loading. The design is at ${toText(ok.currentWingLoadingKgM2, 1)} kilograms per square metre and the stall limit at ${toText(ok.stallLimitKgM2, 1)}. ${rows
            .map(({ name, need }) => `${name} needs ${Math.round(need)} watts per kilogram`)
            .join(", ")}.`}
          x={[
            ok.points[0].wingLoadingKgM2,
            ok.points[ok.points.length - 1].wingLoadingKgM2,
          ]}
          y={niceDomain(
            0,
            Math.max(...ok.points.map(({ envelopeWPerKg }) => envelopeWPerKg)),
            5
          )}
          xLabel="Wing loading, kg/m²"
          yLabel="Power needed, W/kg"
          series={CURVES.map(({ key, ...curve }) => ({
            ...curve,
            points: ok.points.map((at): Point => [at.wingLoadingKgM2, at[key]]),
          }))}
          limit={{
            x: ok.stallLimitKgM2,
            label: "Stall limit",
            note: `Not allowed above ${loading(ok.stallLimitKgM2)}`,
          }}
          point={{
            at: [ok.currentWingLoadingKgM2, most.need],
            label: `Your design, ${power(most.need)}`,
          }}
        />
      ) : (
        <Unavailable>
          {result.status === "blocked" ? result.message : ""}
        </Unavailable>
      )}
    </StepFrame>
  );
}
