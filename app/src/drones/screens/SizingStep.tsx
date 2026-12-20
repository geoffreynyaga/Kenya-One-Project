import { installedPower, powerFields } from "../model/powerSystem";
import { toText } from "../model/fields";
import { firstEstimate } from "../model/sizing";
import { SIZING_GROUPS } from "../model/sizingFields";
import { useStudy } from "../state/StudyProvider";
import { CalculationGate } from "../ui/CalculationGate";
import { FieldGroups } from "../ui/FieldGroups";
import { MassFigure } from "../ui/MassFigure";
import { SheetFrame } from "../ui/SheetFrame";

export function SizingStep() {
  const { draft } = useStudy().study;
  const installed = installedPower(draft);
  const result = firstEstimate(draft);
  const ok = result.status === "ok" ? result : null;

  return (
    <SheetFrame
      step="sizing"
      title="Sizing"
      summary={[
        {
          label: "Loaded mass, first estimate",
          value: ok && `${toText(ok.loadedKg, 2)} kg`,
        },
        { label: "Battery", value: ok && `${toText(ok.batteryKg, 2)} kg` },
        { label: "Best lift to drag", value: ok && toText(ok.liftToDrag, 1) },
        {
          label: "Mass per extra kg carried",
          value: ok && `${toText(ok.growth, 2)} kg`,
        },
      ]}
      rail={
        <FieldGroups
          groups={SIZING_GROUPS.map((g) => ({
            ...g,
            fields: powerFields(draft, g.fields),
          }))}
        />
      }
    >
      {result.status === "ok" ? (
        <>
          <MassFigure items={result.items} />
          <p className="mb-0 mt-6 max-w-[68ch] text-value leading-[1.6] text-ink-muted">
            {installed ? (
              <>
                Using {installed.kit.name}. The selected pack and drives have
                fixed masses. Check range and reserve on Energy.
              </>
            ) : (
              <>
                One battery covers {toText(result.distanceKm, 1)} km of still
                air, flown the whole way at the best lift to drag. Climb,
                electronics power and reserve are not in this figure, so the
                aircraft will come out heavier.
              </>
            )}
          </p>
        </>
      ) : (
        <CalculationGate result={result} />
      )}
    </SheetFrame>
  );
}
