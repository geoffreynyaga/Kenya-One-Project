import { useMemo, useState } from "react";
import { setupId } from "../model/equipment";
import type { Evaluation } from "../model/evaluate";
import { isLocked, toText } from "../model/fields";
import { packCells, selectedHardware } from "../model/hardware";
import {
  compareHardware,
  hardwareFlights,
  type HardwareOption,
} from "../model/hardwareComparison";
import { selectedLift } from "../model/liftSystem";
import { motorCount } from "../model/powerSystem";
import type { Draft } from "../model/study";
import { CalculationGate } from "./CalculationGate";
import { Button, SELECT } from "./controls";
import { massLabel } from "./PartsList";
import { massAndSize, Specs } from "./Specs";

function issueCount(option: HardwareOption) {
  if (option.wh === null) return "unavailable";
  const count = option.failed.length;
  return `${count} ${count === 1 ? "limit" : "limits"}`;
}

function fitOption(option: HardwareOption) {
  return (
    <option key={option.kit.id} value={option.kit.id}>
      {option.kit.name}, {toText(option.wh!, 1)} Wh
    </option>
  );
}

function excludedOption(option: HardwareOption) {
  return (
    <option key={option.kit.id} value={option.kit.id}>
      {option.kit.name}, {issueCount(option)}
    </option>
  );
}

function formatReasons(reasons: string[]) {
  return reasons.map((label) => label.toLowerCase()).join(", ");
}

export function HardwarePicker({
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
  const flights = useMemo(() => hardwareFlights(flightDraft), [flightDraft]);
  const { options, fitting, excluded, best } = useMemo(
    () => compareHardware(draft, flights),
    [draft, flights]
  );
  const kit = selectedHardware(draft);
  const lift = selectedLift(draft);
  const count = motorCount(draft);
  const locked = isLocked(draft, "hardwareId");
  const active = options.find((option) => option.kit === kit);
  const unavailable = options.every(({ result }) => result.status !== "ok")
    ? options[0].result
    : null;
  const invalid = !kit && Boolean(draft.choices.hardwareId);
  const draw = result?.energy.packs.reduce(
    (sum, pack) => sum + pack.drawnWh,
    0
  );
  const unconfirmedPositions = draft.choices.equipmentSetup !== setupId(draft);
  const install = (hardwareId: string) => write({ hardwareId });

  const globalUnchecked = useMemo(() => {
    const labels = new Set<string>();
    for (const option of fitting.length ? fitting : excluded)
      for (const label of option.unchecked) labels.add(label);
    return [...labels];
  }, [fitting, excluded]);

  const wrongVoltage = lift
    ? excluded.filter(({ kit: item }) => item.battery.volts !== lift.volts)
    : [];
  const otherExcluded = lift
    ? excluded.filter(({ kit: item }) => item.battery.volts === lift.volts)
    : excluded;
  const wrongCells = [
    ...new Set(wrongVoltage.map(({ kit: item }) => `${packCells(item.battery.volts)}S`)),
  ];
  const closest = excluded.find((option) => option.wh !== null) ?? null;

  let fitSummary = `${fitting.length} of ${options.length} ${fitting.length === 1 ? "fits" : "fit"} checked limits.`;
  if (best && kit === best.kit) {
    fitSummary = `${fitting.length} of ${options.length} ${fitting.length === 1 ? "fits" : "fit"}. Lowest mission energy (${toText(best.wh!, 1)} Wh).`;
  } else if (best) {
    const current = draw !== undefined ? ` (current: ${toText(draw, 1)} Wh)` : "";
    fitSummary = `${fitting.length} of ${options.length} ${fitting.length === 1 ? "fits" : "fit"}. Lowest energy: ${best.kit.name}, ${toText(best.wh!, 1)} Wh${current}.`;
  }

  return (
    <div className="mb-2 text-copy">
      <label className="block">
        <span className="mb-1.5 block text-ink">Power system</span>
        <select
          className={`w-full ${SELECT}`}
          disabled={locked}
          aria-invalid={invalid}
          value={invalid ? "unknown" : (kit?.id ?? "")}
          onChange={(e) => install(e.target.value)}
        >
          {invalid && (
            <option value="unknown" disabled>
              Choose a current system
            </option>
          )}
          <option value="">Estimate by mass share</option>
          {unavailable ? (
            options.map(({ kit: option }) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))
          ) : (
            <>
              {fitting.length > 0 &&
                (showAll || (active && !active.fits) ? (
                  <optgroup label="Fits calculations">
                    {fitting.map(fitOption)}
                  </optgroup>
                ) : (
                  fitting.map(fitOption)
                ))}
              {!showAll && active && !active.fits && (
                <optgroup label="Selected, outside limits">
                  {excludedOption(active)}
                </optgroup>
              )}
              {showAll && excluded.length > 0 && (
                <optgroup label="Outside limits">
                  {excluded.map(excludedOption)}
                </optgroup>
              )}
            </>
          )}
        </select>
      </label>

      {locked || draft.provisional.includes("hardwareId") ? (
        <p className="m-0 mt-1 text-small">
          {locked && <span className="mr-2 text-ink-muted">Locked</span>}
          {draft.provisional.includes("hardwareId") && (
            <span className="text-attention-line">Estimate</span>
          )}
        </p>
      ) : null}

      {unavailable && unavailable.status !== "ok" ? (
        <details className="mt-1.5 text-small">
          <summary className="cursor-pointer text-ink">
            Resolve inputs to compare power systems
          </summary>
          <CalculationGate result={unavailable} />
        </details>
      ) : (
        <div className="mt-2 flex flex-col gap-1.5 text-small" aria-live="polite">
          {fitting.length > 0 ? (
            <>
              <p className="m-0 text-ink-body">{fitSummary}</p>
              {best && kit !== best.kit && !locked && (
                <div>
                  <Button onClick={() => install(best.kit.id)}>
                    Use suggested system
                  </Button>
                </div>
              )}
            </>
          ) : (
            <div>
              <p className="m-0 text-accent-dark">
                None of the {options.length} catalogue systems fit.
              </p>
              {closest && closest.kit !== kit && (
                <p className="m-0 mt-1 text-ink-muted">
                  Closest: {closest.kit.name}. Fails{" "}
                  {formatReasons(closest.failed)}.
                </p>
              )}
            </div>
          )}

          {globalUnchecked.length > 0 && (
            <p className="m-0 text-ink-muted">
              Not checked: {formatReasons(globalUnchecked)}.
            </p>
          )}

          {!locked && excluded.length > 0 && (
            <label className="mt-0.5 flex cursor-pointer items-center gap-2 text-ink-body">
              <input
                type="checkbox"
                className="accent-ink"
                checked={showAll}
                onChange={(e) => setShowAll(e.target.checked)}
              />
              Show systems that do not fit ({excluded.length})
            </label>
          )}
        </div>
      )}

      {active && active.failed.length > 0 && (
        <div className="mt-2 text-small text-accent-dark">
          <p className="m-0 font-medium">Selected system fails:</p>
          <ul className="m-0 mt-1 list-disc pl-4">
            {active.failed.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </div>
      )}

      {kit && (
        <Specs
          about={kit.about}
          rows={[
            {
              label: "Drive",
              value: `${count} × ${kit.motor.name}, ${kit.prop.name}`,
              note: `Motor ${massAndSize(kit.motor.kg - kit.prop.kg, kit.motor.sizeMm)}. Propeller ${massLabel(kit.prop.kg)}`,
            },
            ...(kit.props
              ? [{ label: "Propellers tested", value: `${kit.props} inch` }]
              : []),
            {
              label: "ESC",
              value: kit.esc.name,
              note: massAndSize(kit.esc.kg, kit.esc.sizeMm),
            },
            {
              label: "Battery",
              value: `${kit.battery.name} per charge (${toText(kit.battery.wh, 1)} Wh)`,
              note: massAndSize(kit.battery.kg, kit.battery.sizeMm),
            },
          ]}
        />
      )}

      {(fitting.length > 0 || kit) && unconfirmedPositions && (
        <p className="m-0 mt-1.5 text-small text-ink-muted">
          Fit checks exclude unconfirmed positions.
        </p>
      )}

      {kit && (
        <details className="mt-2 text-small text-ink-muted">
          <summary className="cursor-pointer">Specs and sources</summary>
          <dl className="m-0 mt-1.5 flex flex-col gap-1 [&>div]:flex [&>div]:justify-between [&>div]:gap-3 [&_dd]:m-0 [&_dd]:text-right [&_dd]:text-ink">
            <div>
              <dt>Bench max</dt>
              <dd>
                {toText(kit.motor.testThrustG / 1000, 2)} kg at{" "}
                {kit.motor.testV} V, {kit.motor.testA} A (
                {toText(kit.motor.testW, 0)} W)
              </dd>
            </div>
          </dl>
          <p className="m-0 mt-1.5">
            Static bench measurement only. Verify thrust at speed, sustained
            power, cooling and connectors separately.
          </p>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
            {[kit.motor, kit.prop, kit.esc, kit.battery].map((part) => (
              <a
                key={part.name}
                className="underline"
                href={part.source}
                target="_blank"
                rel="noreferrer"
              >
                {part.name}
              </a>
            ))}
          </div>
        </details>
      )}

      {!unavailable && excluded.length > 0 && (
        <details className="mt-2 text-small text-ink-muted">
          <summary className="cursor-pointer">
            Why {excluded.length}{" "}
            {excluded.length === 1 ? "system does" : "systems do"} not fit
          </summary>
          <div className="mt-1.5 flex flex-col gap-2">
            {otherExcluded.length > 0 && (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {otherExcluded.map((option) => (
                  <li key={option.kit.id}>
                    <div className="font-medium text-ink">
                      {option.kit.name}
                    </div>
                    <div>
                      {option.wh === null
                        ? "Unavailable"
                        : option.failed.join(", ")}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {wrongVoltage.length > 0 && lift && (
              <p className="m-0">
                {wrongVoltage.length}{" "}
                {wrongVoltage.length === 1 ? "system uses" : "systems use"}{" "}
                {wrongCells.join(" or ")} batteries and{" "}
                {wrongVoltage.length === 1 ? "does" : "do"} not match the{" "}
                {packCells(lift.volts)}S lift motors.
              </p>
            )}
          </div>
        </details>
      )}
    </div>
  );
}
