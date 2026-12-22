import type { Evaluation } from "../model/evaluate";
import { isLocked, toText } from "../model/fields";
import {
  LIFT_ID,
  LIFT_ROTORS,
  LIFT_SYSTEMS,
  selectedLift,
  thrustToWeight,
} from "../model/liftSystem";
import type { Draft } from "../model/study";
import { SELECT } from "./controls";

/** The motor, propeller and controller at each of the four lift positions. */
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
  return (
    <div className="mb-2 py-1 text-copy">
      <label className="flex flex-wrap items-center gap-2">
        Lift motors
        <select
          className={`w-full ${SELECT}`}
          value={lift?.id ?? ""}
          aria-invalid={!lift}
          disabled={isLocked(draft, LIFT_ID)}
          onChange={(event) => write({ [LIFT_ID]: event.target.value })}
        >
          <option value="" disabled>
            Choose lift motors
          </option>
          {LIFT_SYSTEMS.map(({ id, name, test }) => (
            <option key={id} value={id}>
              {name} · {toText(test.thrustKg, 2)} kg each
            </option>
          ))}
        </select>
      </label>
      {lift ? (
        <>
          {result ? (
            <p className="mb-0 mt-1">
              {LIFT_ROTORS} rotors give{" "}
              {toText(thrustToWeight(lift, result.takeoffKg), 2)} times the
              take-off weight at full throttle on the bench.
            </p>
          ) : null}
          <details className="mt-1 text-ink-muted">
            <summary className="cursor-pointer">Manufacturer data</summary>
            <p>
              The highest static test point per motor was {lift.test.thrustKg}{" "}
              kg at {lift.test.volts} V and {lift.test.amps} A. Each mass is
              motor, propeller and controller together. The booms are for the
              drawing only and add no mass.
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
