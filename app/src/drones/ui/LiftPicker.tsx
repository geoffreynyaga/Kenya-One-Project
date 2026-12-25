import { useMemo, useState } from "react";
import { evaluateFlight, type Evaluation } from "../model/evaluate";
import { isLocked, toText, writeChoices } from "../model/fields";
import { packCells, selectedHardware } from "../model/hardware";
import {
  LIFT_ID,
  LIFT_ROTORS,
  liftMotors,
  LIFT_SYSTEMS,
  selectedLift,
  thrustToWeight,
  tiltsFront,
  type LiftSystem,
} from "../model/liftSystem";
import type { Draft } from "../model/study";
import { SELECT } from "./controls";

interface LiftOption {
  system: LiftSystem;
  totalThrustKg: number | null;
  takeoffKg: number | null;
  ratio: number | null;
  fits: boolean;
}

function liftOptionLabel(
  { system, totalThrustKg, ratio }: LiftOption,
  tilts: boolean
) {
  if (totalThrustKg !== null && ratio !== null) {
    return `${system.name}, ${toText(totalThrustKg, 1)} kg total (${toText(ratio, 1)}× MTOW)`;
  }
  if (!tilts) {
    return `${system.name}, ${toText(LIFT_ROTORS * system.test.thrustKg, 1)} kg total`;
  }
  return `${system.name}, ${toText(system.test.thrustKg, 2)} kg each`;
}

function liftOptionElement(option: LiftOption, tilts: boolean) {
  return (
    <option key={option.system.id} value={option.system.id}>
      {liftOptionLabel(option, tilts)}
    </option>
  );
}

/** The motor, propeller and controller at each position that only lifts. */
export function LiftPicker({
  draft,
  flightDraft = draft,
  result,
  write,
}: {
  draft: Draft;
  flightDraft?: Draft;
  result: Evaluation | null;
  write: (choices: Record<string, string>) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const lift = selectedLift(draft);
  const tilts = tiltsFront(draft);
  const kit = selectedHardware(draft);
  const front = (tilts && kit) || undefined;
  const locked = isLocked(draft, LIFT_ID);

  const options = useMemo<LiftOption[]>(() => {
    const canScoreTotal = !tilts || Boolean(front);
    return LIFT_SYSTEMS.map((system) => {
      if (!canScoreTotal) {
        return {
          system,
          totalThrustKg: null,
          takeoffKg: null,
          ratio: null,
          fits: false,
        };
      }
      const totalThrustKg =
        (LIFT_ROTORS / 2) *
        (system.test.thrustKg +
          (front ? front.motor.testThrustG / 1000 : system.test.thrustKg));
      const evaluation = evaluateFlight(
        writeChoices(flightDraft, { [LIFT_ID]: system.id })
      );
      if (evaluation.status !== "ok") {
        return {
          system,
          totalThrustKg,
          takeoffKg: null,
          ratio: null,
          fits: false,
        };
      }
      const ratio = totalThrustKg / evaluation.takeoffKg;
      return {
        system,
        totalThrustKg,
        takeoffKg: evaluation.takeoffKg,
        ratio,
        fits: ratio > 1,
      };
    });
  }, [flightDraft, front, tilts]);

  const canFilter = options.some(({ ratio }) => ratio !== null);
  const fitting = canFilter ? options.filter(({ fits }) => fits) : options;
  const belowMtow = canFilter ? options.filter(({ fits }) => !fits) : [];
  const active = options.find(({ system }) => system === lift);

  const matched = kit
    ? fitting.filter(({ system }) => system.volts === kit.battery.volts)
    : fitting;
  const otherVoltages = kit
    ? fitting.filter(({ system }) => system.volts !== kit.battery.volts)
    : [];

  const ratio =
    lift && result && (front || !tilts)
      ? thrustToWeight(lift, result.takeoffKg, front)
      : null;

  let primaryOptions = fitting.map((option) =>
    liftOptionElement(option, tilts)
  );
  if (kit && otherVoltages.length > 0) {
    primaryOptions = [
      ...(matched.length > 0
        ? [
            <optgroup
              key="matched"
              label={`Matches ${packCells(kit.battery.volts)}S battery`}
            >
              {matched.map((option) => liftOptionElement(option, tilts))}
            </optgroup>,
          ]
        : []),
      <optgroup key="other-voltages" label="Other voltages">
        {otherVoltages.map((option) => liftOptionElement(option, tilts))}
      </optgroup>,
    ];
  } else if (
    fitting.length > 0 &&
    (showAll || (active && !active.fits && canFilter))
  ) {
    primaryOptions = [
      <optgroup key="supports-mtow" label="Supports MTOW">
        {fitting.map((option) => liftOptionElement(option, tilts))}
      </optgroup>,
    ];
  }

  return (
    <div className="mb-3 text-copy">
      <label className="block">
        <span className="mb-1.5 block text-ink">
          {tilts ? "Rear lift motors" : "Lift motors"}
        </span>
        <select
          className={`w-full ${SELECT}`}
          value={lift?.id ?? ""}
          aria-invalid={!lift}
          disabled={locked}
          onChange={(event) => write({ [LIFT_ID]: event.target.value })}
        >
          <option value="" disabled>
            Choose {tilts ? "rear lift motors" : "lift motors"}
          </option>
          {primaryOptions}
          {canFilter && !showAll && active && !active.fits ? (
            <optgroup label="Selected, below MTOW">
              {liftOptionElement(active, tilts)}
            </optgroup>
          ) : null}
          {canFilter && showAll && belowMtow.length > 0 ? (
            <optgroup label="Below MTOW">
              {belowMtow.map((option) => liftOptionElement(option, tilts))}
            </optgroup>
          ) : null}
        </select>
      </label>

      {canFilter && fitting.length === 0 ? (
        <p className="m-0 mt-1.5 text-small text-accent-dark">
          No lift motor set in the catalogue can lift this MTOW.
        </p>
      ) : null}

      {canFilter && belowMtow.length > 0 && !locked ? (
        <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-small text-ink-body">
          <input
            type="checkbox"
            className="accent-ink"
            checked={showAll}
            onChange={(event) => setShowAll(event.target.checked)}
          />
          Show motors below MTOW ({belowMtow.length})
        </label>
      ) : null}

      {lift ? (
        <>
          {tilts && !front ? (
            <p className="m-0 mt-1.5 text-small text-ink-muted">
              Choose a power system to check hover thrust.
            </p>
          ) : null}
          {ratio !== null ? (
            <p
              className={`m-0 mt-1.5 text-small ${
                ratio <= 1 ? "text-accent-dark" : "text-ink-body"
              }`}
            >
              {front
                ? `Tilting pair and ${liftMotors(draft)} rear rotors: `
                : `${liftMotors(draft)} rotors: `}
              <span className="font-medium">
                {toText(ratio, 2)} times the takeoff weight
              </span>{" "}
              on the bench
              {ratio <= 1 ? " (cannot lift MTOW)." : "."}
            </p>
          ) : null}
          <details className="mt-1.5 text-small text-ink-muted">
            <summary className="cursor-pointer">Specs and sources</summary>
            <dl className="m-0 mt-1.5 flex flex-col gap-1 [&>div]:flex [&>div]:justify-between [&>div]:gap-3 [&_dd]:m-0 [&_dd]:text-right [&_dd]:text-ink">
              <div>
                <dt>Bench max</dt>
                <dd>
                  {toText(lift.test.thrustKg, 2)} kg at {lift.test.volts} V,{" "}
                  {lift.test.amps} A
                </dd>
              </div>
              <div>
                <dt>Each unit</dt>
                <dd>{Math.round(lift.kg * 1000)} g (motor, prop, ESC)</dd>
              </div>
            </dl>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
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
