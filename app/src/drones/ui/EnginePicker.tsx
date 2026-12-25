import { useMemo } from "react";

import {
  ENGINE,
  ENGINE_MOUNT,
  LIFT_BATTERY,
  selectedEngine,
  selectedLiftBattery,
} from "../model/engine";
import { evaluateFlight, type Evaluation } from "../model/evaluate";
import {
  isLocked,
  readChoice,
  toText,
  writeChoices,
  type ChoiceField,
} from "../model/fields";
import { BATTERIES } from "../model/hardware";
import { selectedLift } from "../model/liftSystem";
import type { Draft } from "../model/study";
import { SELECT } from "./controls";
import { massLabel } from "./PartsList";
import { massAndSize, Specs } from "./Specs";

type Write = (choices: Record<string, string>) => void;

/** Hover time of one charge in words, or null when hover is not worked out. */
function hoverOf({ energy, evidence }: Evaluation) {
  if (energy.longestHoverMin === null) return null;
  return evidence.some(
    ({ id, finding }) => id === "lift-thrust" && finding === "not-met"
  )
    ? "too heavy for the lift motors"
    : `${toText(energy.longestHoverMin, 1)} min hover`;
}

function Picker({
  field,
  draft,
  write,
}: {
  field: ChoiceField;
  draft: Draft;
  write: Write;
}) {
  const value = readChoice(draft, field);
  return (
    <label className="mb-3 block">
      <span className="mb-1.5 block text-ink">{field.label}</span>
      <select
        className={`w-full ${SELECT}`}
        value={value ?? ""}
        aria-invalid={!value}
        disabled={isLocked(draft, field.id)}
        onChange={(event) => write({ [field.id]: event.target.value })}
      >
        {value ? null : (
          <option value="" disabled>
            Choose one
          </option>
        )}
        {field.options.map(({ value: option, label, note }) => (
          <option key={option} value={option}>
            {option === field.fallback || field === ENGINE_MOUNT
              ? label
              : `${label}, ${note}`}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The petrol engine that turns the cruise propeller, and the battery beside it. */
export function EnginePicker({
  draft,
  flightDraft,
  result,
  write,
  onMount,
}: {
  draft: Draft;
  flightDraft: Draft;
  result: Evaluation | null;
  write: Write;
  /** Called with the end of the aircraft the engine goes to. */
  onMount: (mount: string) => void;
}) {
  const engine = selectedEngine(draft);
  const battery = selectedLiftBattery(draft);
  const lift = selectedLift(draft);
  const fuel = result?.energy.fuel;
  const power = result?.energy.checks.find(({ id }) => id === "engine-power");
  const hover = result && hoverOf(result);
  const batteries = useMemo(
    () => ({
      ...LIFT_BATTERY,
      options: LIFT_BATTERY.options.flatMap((option) => {
        if (option.value === LIFT_BATTERY.fallback) return [option];
        const item = BATTERIES.find(({ id }) => id === option.value)!;
        if (lift && item.volts !== lift.volts && item !== battery) return [];
        const flight = evaluateFlight(
          writeChoices(flightDraft, { [LIFT_BATTERY.id]: item.id })
        );
        const time = flight.status === "ok" ? hoverOf(flight) : null;
        return [
          {
            ...option,
            note: `${massLabel(item.kg)}${time ? `, ${time}` : ""}`,
          },
        ];
      }),
    }),
    [flightDraft, lift, battery]
  );

  return (
    <div className="mb-2 text-copy">
      <Picker field={ENGINE} draft={draft} write={write} />
      <Picker
        field={ENGINE_MOUNT}
        draft={draft}
        write={(choices) => onMount(choices[ENGINE_MOUNT.id])}
      />
      <Picker field={batteries} draft={draft} write={write} />
      {power && !power.passed ? (
        <p className="m-0 mt-2 text-small text-accent-dark">
          Too little engine power. {power.detail}
        </p>
      ) : null}
      <Specs
        rows={[
          ...(hover ? [{ label: "Each charge", value: hover }] : []),
          ...(battery
            ? [{ label: "Battery weight", value: massLabel(battery.kg) }]
            : []),
          ...(engine
            ? [{ label: "Engine weight", value: massLabel(engine.kg) }]
            : []),
          ...(fuel
            ? [{ label: "Fuel weight", value: massLabel(fuel.loadedKg) }]
            : []),
        ]}
      />
      <p className="m-0 mt-2 flex flex-wrap gap-x-3 gap-y-1 text-small text-ink-muted">
        {[battery, engine].map((part) =>
          part ? (
            <a
              key={part.name}
              className="underline"
              href={part.source}
              target="_blank"
              rel="noreferrer"
            >
              {part.name}
            </a>
          ) : null
        )}
      </p>
      {engine ? (
        <details className="mt-1.5 text-small text-ink-muted">
          <summary className="cursor-pointer">Engine and battery specs</summary>
          <Specs
            about={engine.about}
            rows={[
              {
                label: "Rated power",
                value: `${toText(engine.ratedW / 1000, 2)} kW at ${engine.rpm} rpm`,
              },
              { label: "Weights", value: engine.masses },
              { label: "Engine size", value: engine.dimensions },
              { label: "Propellers", value: `${engine.props} inch` },
              ...(battery
                ? [
                    {
                      label: "Battery size",
                      value: massAndSize(battery.kg, battery.sizeMm),
                    },
                  ]
                : []),
            ]}
          />
        </details>
      ) : null}
    </div>
  );
}
