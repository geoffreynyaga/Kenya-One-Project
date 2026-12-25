import type { Evaluation } from "../model/evaluate";
import { isLocked, toText } from "../model/fields";
import {
  LIFT_ID,
  liftMotors,
  LIFT_SYSTEMS,
  selectedLift,
  thrustToWeight,
  tiltsFront,
} from "../model/liftSystem";
import { selectedHardware } from "../model/hardware";
import type { Draft } from "../model/study";
import { SELECT } from "./controls";

/** The motor, propeller and controller at each position that only lifts. */
export function LiftPicker({
  draft,
  result,
  write,
}: {
  draft: Draft;
  result: Evaluation | null;
  write: (choices: Record<string, string>) => void;
}) {
  const lift = selectedLift(draft);
  const tilts = tiltsFront(draft);
  const front = (tilts && selectedHardware(draft)) || undefined;
  return (
    <div className="mb-2 py-1 text-copy">
      <label className="flex flex-wrap items-center gap-2">
        {tilts ? "Rear lift motors" : "Lift motors"}
        <select
          className={`w-full ${SELECT}`}
          value={lift?.id ?? ""}
          aria-invalid={!lift}
          disabled={isLocked(draft, LIFT_ID)}
          onChange={(event) => write({ [LIFT_ID]: event.target.value })}
        >
          <option value="" disabled>
            Choose {tilts ? "rear lift motors" : "lift motors"}
          </option>
          {LIFT_SYSTEMS.map(({ id, name, test }) => (
            <option key={id} value={id}>
              {name}, {toText(test.thrustKg, 2)} kg each
            </option>
          ))}
        </select>
      </label>
      {lift ? (
        <>
          {tilts && !front ? (
            <p className="mb-0 mt-1">
              Choose a power system to see the thrust of the tilting pair.
            </p>
          ) : null}
          {result && (front || !tilts) ? (
            <p className="mb-0 mt-1">
              {front
                ? `The tilting pair and ${liftMotors(draft)} lift motors give`
                : `${liftMotors(draft)} rotors give`}{" "}
              {toText(thrustToWeight(lift, result.takeoffKg, front), 2)} times
              the takeoff weight at full throttle on the bench.
            </p>
          ) : null}
          <details className="mt-1 text-ink-muted">
            <summary className="cursor-pointer">Manufacturer data</summary>
            <p>
              The highest static test point per motor was {lift.test.thrustKg}{" "}
              kg at {lift.test.volts} V and {lift.test.amps} A. Each mass is
              motor, propeller and controller together.
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {lift.sources.map(({ name, url }) => (
                <a
                  key={name}
                  className="underline"
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {name}
                </a>
              ))}
            </div>
          </details>
        </>
      ) : null}
    </div>
  );
}
