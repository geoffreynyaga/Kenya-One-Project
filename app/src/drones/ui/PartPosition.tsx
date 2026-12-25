import { useMemo } from "react";

import type { Geometry } from "../model/designFields";
import {
  axisKeys,
  coordinate,
  enteredAxes,
  keyFor,
  type Part,
} from "../model/equipment";
import { isLocked, readText, toText } from "../model/fields";
import { outlinesOf } from "../model/mesh";
import { useStudy } from "../state/StudyProvider";
import { VALUE_INPUT } from "./controls";
import { Slider } from "./Slider";

const AXES = ["Aft", "Right", "Up"];

/** How far each slider reaches, in mm, from the size of the airframe. */
function reachOf(geometry: Geometry): [number, number][] {
  const points = outlinesOf(geometry).flat();
  const xs = points.map(([x]) => x);
  const { body, wing } = geometry;
  if (body) xs.push(body.noseX, body.noseX + body.length);
  const half = Math.max(...points.map(([, y]) => Math.abs(y)));
  const deep = Math.max(body?.height ?? 0, (wing?.stations[0].chord ?? 0) / 2);
  return [
    [Math.min(...xs), Math.max(...xs)],
    [-half, half],
    [-deep, deep],
  ].map(([low, high]) => [Math.floor(low * 1000), Math.ceil(high * 1000)]);
}

/** Where the selected part sits, from the wing root leading edge. */
export function PartPosition({
  part,
  geometry,
  write,
}: {
  part: Part;
  geometry: Geometry;
  write: (values: Record<string, string>) => void;
}) {
  const { draft } = useStudy().study;
  const reach = useMemo(() => reachOf(geometry), [geometry]);
  return (
    <>
      {axisKeys.map((axis, i) => {
        const key = keyFor(part.id, axis);
        if (!enteredAxes(part).includes(axis))
          return (
            <div key={key} className="py-1">
              <p className="m-0 flex items-baseline justify-between gap-3">
                <span>
                  {AXES[i]} <span className="text-ink-muted">mm</span>
                </span>
                <span>{toText(part.point[i] * 1000, 2)}</span>
              </p>
              <p className="m-0 text-small text-ink-muted">
                Half the front to rear spacing, which keeps the X layout square.
              </p>
            </div>
          );
        const value = draft.choices[key] ?? toText(part.point[i] * 1000, 2);
        const reading = readText(value, coordinate);
        const at = reading.status === "ok" ? reading.value : null;
        const locked = isLocked(draft, key);
        return (
          <div key={key} className="py-1">
            <label className="flex items-baseline justify-between gap-3">
              <span>
                {AXES[i]} <span className="text-ink-muted">mm</span>
              </span>
              <input
                className={VALUE_INPUT}
                disabled={locked}
                value={value}
                inputMode="decimal"
                aria-invalid={at === null}
                onChange={(event) => write({ [key]: event.target.value })}
              />
            </label>
            {at === null || locked ? null : (
              <Slider
                aria-label={`${AXES[i]} slider`}
                min={Math.min(reach[i][0], at)}
                max={Math.max(reach[i][1], at)}
                step={1}
                value={at}
                onChange={(event) => write({ [key]: event.target.value })}
              />
            )}
          </div>
        );
      })}
      <p className="m-0 mt-1 text-small text-ink-muted">
        From the wing root leading edge on the centreline.
      </p>
    </>
  );
}
