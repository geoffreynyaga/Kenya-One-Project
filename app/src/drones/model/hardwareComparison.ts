import { setupId } from "./equipment";
import {
  evaluateFlight,
  checkAssembly,
  type EvaluationResult,
} from "./evaluate";
import { writeChoices } from "./fields";
import { HARDWARE, type Hardware } from "./hardware";
import { selectedLift } from "./liftSystem";
import { LIMITS } from "./limitFields";
import { brokenLimits } from "./objectives";
import type { Draft } from "./study";

export interface HardwareOption {
  kit: Hardware;
  result: EvaluationResult;
  /** Checks that explicitly failed, plus any broken user limits. */
  failed: string[];
  /** Checks not yet evaluated that prevent ranking this option as best. */
  unchecked: string[];
  /** Combined blockers kept for callers that need every reason. */
  reasons: string[];
  /** Passes every checked calculation and user limit. */
  fits: boolean;
  wh: number | null;
}

/** Re-evaluate every option with its own mass and reserve. A user's
 * optional bounds apply, but the fixed geometry needs no new span bound. */
export function hardwareFlights(draft: Draft) {
  const limits = LIMITS.filter((field) => draft.choices[field.id]?.trim());
  return HARDWARE.map((kit) =>
    evaluateFlight(writeChoices(draft, { hardwareId: kit.id }), limits)
  );
}

export function compareHardware(
  draft: Draft,
  flights = hardwareFlights(draft)
) {
  const lift = selectedLift(draft);
  const options: HardwareOption[] = HARDWARE.map((kit, index) => {
    const next = writeChoices(draft, { hardwareId: kit.id });
    // For a comparison only, hold the confirmed mounting locations fixed.
    // Installing the new kit still requires the designer to confirm the layout.
    const trial =
      draft.choices.equipmentSetup === setupId(draft)
        ? writeChoices(next, { equipmentSetup: setupId(next) })
        : next;
    const result = checkAssembly(trial, flights[index]);
    if (result.status !== "ok")
      return {
        kit,
        result,
        failed: [],
        unchecked: [],
        reasons: [],
        fits: false,
        wh: null,
      };

    const failed = [
      ...result.evidence
        .filter((item) => item.finding === "not-met")
        .map((item) => item.label),
      ...brokenLimits(next, result),
    ];
    const unchecked = result.evidence
      .filter((item) => item.finding !== "not-met" && item.blocksComparison)
      .map((item) => item.label);
    const reasons = [...failed, ...unchecked];
    const wh = result.energy.packs.reduce((sum, pack) => sum + pack.drawnWh, 0);
    return {
      kit,
      result,
      failed,
      unchecked,
      reasons,
      fits: failed.length === 0,
      wh,
    };
  });

  const fitting = options
    .filter((option) => option.fits && option.wh !== null)
    .sort((a, b) => a.wh! - b.wh!);

  const excluded = options
    .filter((option) => !option.fits)
    .sort((a, b) => {
      if (lift) {
        const aMatch = a.kit.battery.volts === lift.volts ? 0 : 1;
        const bMatch = b.kit.battery.volts === lift.volts ? 0 : 1;
        if (aMatch !== bMatch) return aMatch - bMatch;
      }
      const aReady = a.wh !== null ? 0 : 1;
      const bReady = b.wh !== null ? 0 : 1;
      if (aReady !== bReady) return aReady - bReady;
      if (a.failed.length !== b.failed.length)
        return a.failed.length - b.failed.length;
      return (a.wh ?? Infinity) - (b.wh ?? Infinity);
    });

  const eligible = fitting.filter((option) => !option.unchecked.length);
  const best = eligible[0] ?? null;
  return { options, fitting, excluded, best };
}
