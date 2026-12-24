import { installedPower, powerFields } from "../model/powerSystem";
import { toText } from "../model/fields";
import { firstEstimate } from "../model/sizing";
import { sizingGroupsFor } from "../model/sizingFields";
import { useStudy } from "../state/StudyProvider";
import { CalculationGate } from "../ui/CalculationGate";
import { Notice } from "../ui/controls";
import { FieldGroups } from "../ui/FieldGroups";
import { MassFigure } from "../ui/MassFigure";
import { SizingSweepFigure } from "../ui/SizingSweepFigure";
import { PanelSection, StepFrame } from "../ui/StepFrame";

const CLASS_LABELS: Record<string, string> = {
  UAV_Small: "Raymer Small UAV",
  UAV_Tac_Recce_or_UCAV: "Raymer Tactical / UCAV",
  UAV_High_Altitude: "Raymer High Altitude UAV",
};

export function SizingStep() {
  const { draft } = useStudy().study;
  const installed = installedPower(draft);
  const result = firstEstimate(draft);
  const ok = result.status === "ok" ? result : null;

  const check = ok?.emptyWeightCheck ?? null;
  const deltaPts = check
    ? (check.design_fraction - check.statistical_fraction) * 100
    : null;
  let deltaNote = "";
  if (deltaPts !== null) {
    if (Math.abs(deltaPts) <= 2.5) {
      deltaNote = "In line with the reference class.";
    } else if (deltaPts < 0) {
      deltaNote = `${toText(Math.abs(deltaPts), 1)} percentage points lighter than the reference class.`;
    } else {
      deltaNote = `${toText(deltaPts, 1)} percentage points heavier than the reference class.`;
    }
  }

  let summaryNote = "";
  if (ok) {
    if (installed) {
      summaryNote = `Using ${installed.kit.name}. The selected pack and drives have fixed masses. Check range and reserve on Energy.`;
    } else if (ok.propulsionType === "battery") {
      summaryNote = `One battery covers ${toText(ok.distanceKm, 1)} km of still air, flown the whole way at the best lift to drag. Climb, electronics power and reserve are not in this figure, so the aircraft will come out heavier.`;
    } else {
      summaryNote = `Fuel mass covers ${toText(ok.distanceKm, 1)} km of still air at the best lift to drag using Gundlach chapter 3 Breguet sizing. The multi-phase Energy step currently models battery electric flight only.`;
    }
  }

  return (
    <StepFrame
      step="sizing"
      title="Sizing"
      alerts={
        ok && ok.warnings.length ? (
          <div className="flex flex-col gap-2 p-3">
            {ok.warnings.map((warning) => (
              <Notice key={warning}>{warning}</Notice>
            ))}
          </div>
        ) : undefined
      }
      summary={[
        {
          label: "Loaded mass, first estimate",
          value: ok && `${toText(ok.loadedKg, 2)} kg`,
        },
        {
          label: ok?.energyLabel ?? "Battery",
          value: ok && `${toText(ok.batteryKg, 2)} kg`,
        },
        { label: "Best lift to drag", value: ok && toText(ok.liftToDrag, 1) },
        {
          label: "Mass per extra kg carried",
          value: ok && `${toText(ok.growth, 2)} kg`,
        },
        ...(ok?.requiredPowerW !== null && ok?.requiredPowerW !== undefined
          ? [
              {
                label: "Required shaft power",
                value: `${Math.round(ok.requiredPowerW)} W`,
              },
            ]
          : []),
        ...(ok?.requiredThrustN !== null && ok?.requiredThrustN !== undefined
          ? [
              {
                label: "Required static thrust",
                value: `${toText(ok.requiredThrustN, 1)} N`,
              },
            ]
          : []),
      ]}
      rail={
        <FieldGroups
          groups={sizingGroupsFor(draft, Boolean(installed)).map((group) => ({
            ...group,
            fields: powerFields(draft, group.fields),
          }))}
        />
      }
      after={
        check && deltaPts !== null ? (
          <PanelSection
            title="Empty weight check"
            hint={{
              label: "Empty weight check",
              body: "Raymer Table 3.1 statistical empty-weight curve evaluated at the solved take-off mass. Compare beside this design's empty fraction (everything except payload and energy).",
              typical: "30% to 85% across fixed-wing unmanned aircraft (Gundlach Fig. 3.2)",
              cite: "Raymer, Aircraft Design, 6th ed., Table 3.1; Gundlach, Fig. 3.2",
            }}
          >
            <dl className="m-0 flex flex-col gap-1 text-small">
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">This design</dt>
                <dd className="m-0 font-semibold text-ink">
                  {toText(check.design_fraction * 100, 1)}%
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">
                  {CLASS_LABELS[check.category] ?? check.category}
                </dt>
                <dd className="m-0 font-semibold text-ink">
                  {toText(check.statistical_fraction * 100, 1)}%
                </dd>
              </div>
              <p className="mb-0 mt-1 text-small text-ink-muted">{deltaNote}</p>
            </dl>
          </PanelSection>
        ) : undefined
      }
    >
      {result.status === "ok" ? (
        <div className="flex flex-col gap-7">
          <MassFigure items={result.items} />
          <SizingSweepFigure result={result} />
          <p className="mb-0 max-w-[68ch] text-copy leading-[1.6] text-ink-muted">
            {summaryNote}
          </p>
        </div>
      ) : (
        <CalculationGate result={result} />
      )}
    </StepFrame>
  );
}
