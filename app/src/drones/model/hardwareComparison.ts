import { setupId } from "./equipment";
import { evaluateFlight, checkAssembly } from "./evaluate";
import { writeChoices } from "./fields";
import { HARDWARE } from "./hardware";
import { LIMITS } from "./limitFields";
import { brokenLimits } from "./objectives";
import type { Draft } from "./study";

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
  const options = HARDWARE.map((kit, index) => {
    const next = writeChoices(draft, { hardwareId: kit.id });
    // For a comparison only, hold the confirmed mounting locations fixed.
    // Installing the new kit still requires the designer to confirm the layout.
    const trial =
      draft.choices.equipmentSetup === setupId(draft)
        ? writeChoices(next, { equipmentSetup: setupId(next) })
        : next;
    const result = checkAssembly(trial, flights[index]);
    if (result.status !== "ok") return { kit, result, reasons: [], wh: null };

    const reasons = [
      ...result.evidence
        .filter((item) => item.finding === "not-met" || item.blocksComparison)
        .map((item) => item.label),
      ...brokenLimits(next, result),
    ];
    const wh = result.energy.packs.reduce((sum, pack) => sum + pack.drawnWh, 0);
    return { kit, result, reasons, wh };
  });
  const eligible = options
    .filter((option) => option.wh !== null)
    .filter((option) => !option.reasons.length);
  const best = eligible.sort((a, b) => a.wh - b.wh)[0] ?? null;
  return { options, best };
}
