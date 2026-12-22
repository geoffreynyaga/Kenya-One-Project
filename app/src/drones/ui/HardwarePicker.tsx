import { useMemo } from "react";
import type { Evaluation } from "../model/evaluate";
import { isLocked, toText } from "../model/fields";
import { selectedHardware } from "../model/hardware";
import { compareHardware, hardwareFlights } from "../model/hardwareComparison";
import { motorCount } from "../model/powerSystem";
import type { Draft } from "../model/study";
import { CalculationGate } from "./CalculationGate";
import { SELECT } from "./controls";

function summary(wh: number | null, reasons: string[], compact = false) {
  if (wh === null) return compact ? "" : "Unavailable";
  if (reasons.length) return compact ? " · Check limits" : reasons.join(", ");
  return (compact ? " · " : "") + toText(wh, 1) + " Wh";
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
  const flights = useMemo(() => hardwareFlights(flightDraft), [flightDraft]);
  const { options, best } = useMemo(
    () => compareHardware(draft, flights),
    [draft, flights]
  );
  const kit = selectedHardware(draft);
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
  const install = (hardwareId: string) => write({ hardwareId });
  return (
    <div className="mb-2 py-1 text-copy">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex w-full min-w-0 flex-wrap items-center gap-2">
          Power system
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
            {options.map(({ kit: option, wh, reasons }) => (
              <option key={option.id} value={option.id}>
                {option.name}
                {summary(wh, reasons, true)}
              </option>
            ))}
          </select>
        </label>
        {locked && <span>Locked</span>}
        {draft.provisional.includes("hardwareId") && (
          <span className="text-accent-dark">PROVISIONAL</span>
        )}
        {best && kit !== best.kit && !locked && (
          <button
            type="button"
            className="rounded-md bg-studio-fill px-3 py-[7px] font-medium text-ink hover:bg-ink hover:text-white"
            onClick={() => install(best.kit.id)}
          >
            Use suggested system
          </button>
        )}
      </div>
      {unavailable && unavailable.status !== "ok" ? (
        <details className="mt-1">
          <summary className="cursor-pointer text-accent-dark">
            Resolve inputs to compare power systems
          </summary>
          <CalculationGate result={unavailable} />
        </details>
      ) : (
        <p className="mb-0 mt-1" aria-live="polite">
          {best ? (
            <>
              {kit === best.kit ? (
                "This system has the lowest estimated mission energy."
              ) : (
                <>
                  Lowest estimated mission energy · {best.kit.name} ·{" "}
                  {toText(best.wh, 1)} Wh
                  {draw !== undefined && (
                    <> (current design uses {toText(draw, 1)} Wh)</>
                  )}
                </>
              )}
            </>
          ) : (
            <span className="text-accent-dark">
              No catalogue option meets all mission checks and limits.
            </span>
          )}
        </p>
      )}
      {active && active.reasons.length > 0 && (
        <p className="mb-0 mt-1 text-accent-dark">
          Check the selected system · {active.reasons.join(", ")}
        </p>
      )}
      {kit && (
        <p className="mb-0 mt-1">
          {count} × {kit.motor.name} with {kit.prop.name} and {kit.esc.name} ·
          One {kit.battery.name} per charge ({toText(kit.battery.wh, 1)} Wh
          nominal).
        </p>
      )}
      {(best || kit) && (
        <p className="mt-1 mb-0 text-ink-muted">
          Fit checks exclude unconfirmed positions.
        </p>
      )}
      <details className="mt-1 text-ink-muted">
        <summary className="cursor-pointer">
          Power checks and manufacturer data
        </summary>
        <p>
          Each option uses its own installed mass. The estimate keeps your
          efficiency settings and assumes equal power per motor. Propeller
          thrust at speed, cooling and connector limits need separate checks.
        </p>
        {kit && (
          <>
            <p>
              At {kit.battery.volts} V the highest static test point per motor
              was {kit.motor.testThrustG} gf at {kit.motor.testA} A (
              {toText(kit.motor.testW, 2)} W). This is a bench measurement.
              Verify continuous operation in flight separately.
            </p>
            <p>
              Propeller size is diameter × pitch in inches. The test identifies
              the APC size only. Mass uses the Thin Electric model. Motor length
              includes the shaft. Pack dimensions are nominal and exclude cable
              space.
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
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
          </>
        )}
        {!unavailable && (
          <ul className="mb-1 pl-4">
            {options.map((option) => (
              <li key={option.kit.id}>
                {option.kit.name} · {summary(option.wh, option.reasons)}
              </li>
            ))}
          </ul>
        )}
      </details>
    </div>
  );
}
