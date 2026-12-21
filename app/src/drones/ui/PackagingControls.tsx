import { Link } from "react-router-dom";
import {
  dimensions,
  keyFor,
  positiveMm,
  balance,
  type Part,
} from "../model/equipment";
import { batteryTravel, cgKeys, cgLimits, pointMass } from "../model/packaging";
import { selectedHardware } from "../model/hardware";
import { readText, toText } from "../model/fields";
import type { Geometry } from "../model/designFields";
import { useStudy } from "../state/StudyProvider";
import { Slider } from "./Slider";

type Write = (values: Record<string, string>) => void;
const input =
  "w-[84px] border-b border-dashed border-rule bg-transparent pb-0.5 text-right font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-muted focus:border-ink aria-[invalid=true]:border-accent";
/** Where an unsettled size came from and how to settle it. */
function ProvisionalSize({ part, write }: { part: Part; write: Write }) {
  const { estimate } = part;
  if (!estimate)
    return (
      <span className="text-small text-accent-dark">
        No size yet · excluded from fit checks and CAD
      </span>
    );
  const shown = estimate.sizeMm.map((side) => toText(side, 1)).join(" × ");
  let origin = "";
  if (!estimate.confirmable && part.group !== "Payload")
    origin = ", scaled to the estimated mass. Choose a power system to fix it";
  return (
    <span className="text-small text-accent-dark">
      <span>PROVISIONAL</span> · {shown} mm from{" "}
      {estimate.source ? (
        <a
          className="underline"
          href={estimate.source}
          target="_blank"
          rel="noreferrer"
        >
          {estimate.name}
        </a>
      ) : (
        estimate.name.toLowerCase()
      )}
      {origin}. Excluded from fit checks and CAD until confirmed.{" "}
      {estimate.confirmable && (
        <button
          type="button"
          className="mt-1.5 block rounded-md bg-studio-fill px-3 py-1.5 text-copy font-medium text-ink hover:bg-ink hover:text-white"
          onClick={() =>
            write(
              Object.fromEntries(
                dimensions.map((dim, i) => [
                  keyFor(part.id, dim),
                  toText(estimate.sizeMm[i], 2),
                ])
              )
            )
          }
        >
          Confirm this size
        </button>
      )}
    </span>
  );
}

export function PartSize({ part, write }: { part: Part; write: Write }) {
  const { study } = useStudy();
  const { draft } = study;
  if (pointMass(part))
    return (
      <p className="mb-0 mt-2 text-small text-ink-muted">
        Mass point only. No solid is exported.
      </p>
    );
  const payload = part.group === "Payload";
  const fixed =
    payload ||
    part.kind === "lift" ||
    (selectedHardware(draft) &&
      ["motor", "esc", "battery"].includes(part.kind));
  return (
    <div className="mt-2 flex flex-col gap-1.5">
      {fixed ? (
        <>
          <span>
            {part.sizeMm
              ? part.sizeMm.join(" × ") + " mm · length × width × height"
              : "Dimensions unavailable"}
          </span>
          {payload && (
            <Link className="underline" to={`/drones/${study.id}/payload`}>
              Edit payload
            </Link>
          )}
        </>
      ) : (
        dimensions.map((dim, i) => {
          const key = keyFor(part.id, dim);
          const value = draft.choices[key] ?? "";
          return (
            <label
              key={key}
              className="flex items-baseline justify-between gap-3"
            >
              <span>
                <span className="capitalize">{dim}</span>{" "}
                <span className="text-ink-muted">[mm]</span>
              </span>
              <input
                className={input}
                value={value}
                placeholder={
                  part.estimate ? toText(part.estimate.sizeMm[i], 2) : undefined
                }
                disabled={draft.locked.includes(key)}
                inputMode="decimal"
                aria-invalid={readText(value, positiveMm).status !== "ok"}
                onChange={(e) => write({ [key]: e.target.value })}
              />
            </label>
          );
        })
      )}
      {!part.sizeMm && <ProvisionalSize part={part} write={write} />}
    </div>
  );
}

export function BalanceLimits({
  loads,
  geometry,
  confirmed,
  write,
}: {
  loads: Part[][];
  geometry: Geometry;
  confirmed: boolean;
  write: Write;
}) {
  const {
    study: { draft },
  } = useStudy();
  const limits = cgLimits(draft);
  const travel = batteryTravel(draft, geometry, loads);
  const invalid = !limits && cgKeys.some((k) => draft.choices[k]?.trim());
  const battery = loads[0].find((p) => p.id === "battery");
  return (
    <div className="flex flex-col gap-2">
      {loads.map((parts, i) => {
        const x = confirmed ? (balance(parts)?.[0] ?? null) : null;
        if (!limits || x === null) return null;
        if (x * 1000 >= limits[0] && x * 1000 <= limits[1]) return null;
        const load = i === 0 ? "Launch" : "Landing";
        return (
          <span key={load} className="text-accent-dark">
            {load} balance is outside the limits.
          </span>
        );
      })}
      {cgKeys.map((key, i) => (
        <label key={key} className="flex items-baseline justify-between gap-3">
          <span>
            {i === 0 ? "Forward" : "Aft"} CG limit{" "}
            <span className="text-ink-muted">[mm]</span>
          </span>
          <input
            inputMode="decimal"
            className={input}
            aria-invalid={invalid}
            value={draft.choices[key] ?? ""}
            disabled={draft.locked.includes(key)}
            onChange={(e) => write({ [key]: e.target.value })}
          />
        </label>
      ))}
      {!limits && (
        <span
          className={`text-small ${invalid ? "text-accent-dark" : "text-ink-muted"}`}
        >
          {invalid
            ? "Enter both limits with the forward value no greater than the aft value."
            : "Enter limits from your stability analysis to check both loads."}
        </span>
      )}
      {limits && travel === null && (
        <span>
          Battery travel needs a body, pack dimensions, confirmed positions and
          resolved masses.
        </span>
      )}
      {travel?.length === 0 && (
        <span className="text-accent-dark">
          No battery position at this height and lateral offset meets both CG
          limits and known clearances.
        </span>
      )}
      {travel && travel.length > 0 && (
        <div>
          Battery centre, where both loads balance
          {travel.map(([min, max]) => {
            const start = Math.ceil(min * 100) / 100;
            const end = Math.floor(max * 100) / 100;
            const x = (battery?.point[0] ?? 0) * 1000;
            return (
              <div key={min} className="mt-1 flex flex-wrap items-center gap-x-3 text-small [&>input]:flex-1 [&>input]:basis-24">
                {start > end ? (
                  "Less than 0.01 mm of travel"
                ) : (
                  <>
                    {start} mm
                    <Slider
                      aria-label="Battery position along X"
                      min={start}
                      max={end}
                      step={0.01}
                      disabled={draft.locked.includes("equipment.battery.x")}
                      value={Math.max(start, Math.min(end, x))}
                      onChange={(e) =>
                        write({ "equipment.battery.x": e.target.value })
                      }
                    />
                    {end} mm
                    {(x < start || x > end) && (
                      <button
                        type="button"
                        className="underline"
                        disabled={draft.locked.includes("equipment.battery.x")}
                        onClick={() =>
                          write({
                            "equipment.battery.x": toText((start + end) / 2, 2),
                          })
                        }
                      >
                        Move to centre
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
