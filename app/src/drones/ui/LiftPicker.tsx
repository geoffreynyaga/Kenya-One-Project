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
import { installedPack } from "../model/powerSystem";
import { firstEstimate } from "../model/sizing";
import type { Draft } from "../model/study";
import { SELECT } from "./controls";
import { massLabel } from "./PartsList";
import { massAndSize, Specs } from "./Specs";

interface LiftOption {
  system: LiftSystem;
  totalThrustKg: number | null;
  takeoffKg: number | null;
  ratio: number | null;
  isEstimate: boolean;
  /** No aircraft mass closes with these motors. */
  failed?: boolean;
  fits: boolean;
}

function liftOptionLabel(
  { system, totalThrustKg, ratio, isEstimate, failed }: LiftOption,
  tilts: boolean
) {
  const label = `${system.name}, ${massLabel((tilts ? LIFT_ROTORS / 2 : LIFT_ROTORS) * system.kg)}`;
  if (failed) return `${label}, no mass closes`;
  if (totalThrustKg !== null && ratio !== null)
    return `${label}, lifts ${toText(ratio, 1)}× ${isEstimate ? "est. MTOW" : "MTOW"}`;
  return tilts
    ? `${label}, lifts ${toText(system.test.thrustKg, 2)} kg each`
    : `${label}, lifts ${toText(LIFT_ROTORS * system.test.thrustKg, 1)} kg`;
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
  const battery = installedPack(draft)?.battery;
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
          isEstimate: false,
          fits: false,
        };
      }
      const totalThrustKg =
        (LIFT_ROTORS / 2) *
        (system.test.thrustKg +
          (front ? front.motor.testThrustG / 1000 : system.test.thrustKg));
      const candidate = writeChoices(flightDraft, { [LIFT_ID]: system.id });
      const evaluation = evaluateFlight(candidate);
      if (evaluation.status === "ok") {
        const ratio = totalThrustKg / evaluation.takeoffKg;
        return {
          system,
          totalThrustKg,
          takeoffKg: evaluation.takeoffKg,
          ratio,
          isEstimate: false,
          fits: ratio > 1,
        };
      }
      if (evaluation.status === "failed")
        return {
          system,
          totalThrustKg,
          takeoffKg: null,
          ratio: null,
          isEstimate: false,
          failed: true,
          fits: false,
        };
      const estimate = firstEstimate(candidate);
      if (estimate.status === "ok") {
        const ratio = totalThrustKg / estimate.loadedKg;
        return {
          system,
          totalThrustKg,
          takeoffKg: estimate.loadedKg,
          ratio,
          isEstimate: true,
          fits: ratio > 1,
        };
      }
      return {
        system,
        totalThrustKg,
        takeoffKg: null,
        ratio: null,
        isEstimate: false,
        fits: false,
      };
    });
  }, [flightDraft, front, tilts]);

  const canFilter = options.some(({ ratio }) => ratio !== null);
  const usingEstimate = canFilter && options.every((o) => o.ratio === null || o.isEstimate);
  const fitting = canFilter ? options.filter(({ fits }) => fits) : options;
  const belowMtow = canFilter ? options.filter(({ fits }) => !fits) : [];
  const active = options.find(({ system }) => system === lift);

  const matched = battery
    ? fitting.filter(({ system }) => system.volts === battery.volts)
    : fitting;
  const otherVoltages = battery
    ? fitting.filter(({ system }) => system.volts !== battery.volts)
    : [];

  const ratio =
    lift && result && (front || !tilts)
      ? thrustToWeight(lift, result.takeoffKg, front)
      : active?.ratio ?? null;
  const ratioIsEstimate = !result && Boolean(active?.isEstimate);
  const count = liftMotors(draft);
  const motor = lift?.sources[0];

  let primaryOptions = fitting.map((option) =>
    liftOptionElement(option, tilts)
  );
  if (battery && otherVoltages.length > 0) {
    primaryOptions = [
      ...(matched.length > 0
        ? [
            <optgroup
              key="matched"
              label={`Matches ${packCells(battery.volts)}S battery`}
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
            <optgroup
              label={
                active.failed
                  ? "Selected, no mass closes"
                  : "Selected, below MTOW"
              }
            >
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
          No lift motor set in the catalogue can lift this{" "}
          {usingEstimate ? "estimated MTOW" : "MTOW"}.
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
          Show motors below {usingEstimate ? "estimated MTOW" : "MTOW"} (
          {belowMtow.length})
        </label>
      ) : null}

      {lift && motor ? (
        <>
          {tilts && !front ? (
            <p className="m-0 mt-1.5 text-small text-ink-muted">
              Choose a power system to check hover thrust.
            </p>
          ) : null}
          <Specs
            rows={[
              ...(ratio === null
                ? []
                : [
                    {
                      label: front ? "All rotors lift" : `${count} rotors lift`,
                      value: (
                        <span className={ratio <= 1 ? "text-accent-dark" : ""}>
                          {toText(ratio, 2)} times the{" "}
                          {ratioIsEstimate
                            ? "estimated MTOW"
                            : "takeoff weight"}
                          {ratio <= 1 ? ", too weak" : ""}
                        </span>
                      ),
                    },
                  ]),
              {
                label: `Weight of ${count}`,
                value: massLabel(count * lift.kg),
              },
            ]}
          />
          <p className="m-0 mt-2 text-small text-ink-muted">
            <a
              className="underline"
              href={motor.url}
              target="_blank"
              rel="noreferrer"
            >
              {motor.name}
            </a>
          </p>
          <details className="mt-1.5 text-small text-ink-muted">
            <summary className="cursor-pointer">Lift motor specs</summary>
            <Specs
              about={lift.about}
              rows={[
                ...lift.sources.map(({ name, grams, url }, index) => ({
                  label: ["Motor", "Propeller", "ESC"][index],
                  value: (
                    <a
                      className="underline"
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {name}
                    </a>
                  ),
                  note:
                    index === 0
                      ? massAndSize(grams / 1000, lift.sizeMm)
                      : massLabel(grams / 1000),
                })),
                ...(lift.props
                  ? [{ label: "Propellers advised", value: lift.props }]
                  : []),
                {
                  label: "Most thrust in the bench test",
                  value: `${toText(lift.test.thrustKg, 2)} kg at ${lift.test.volts} V, ${lift.test.amps} A`,
                },
              ]}
            />
          </details>
        </>
      ) : null}
    </div>
  );
}
