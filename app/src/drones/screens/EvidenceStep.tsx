import { selectedHardware } from "../model/hardware";
import { evaluate } from "../model/evaluate";
import { evidenceFields } from "../model/evidenceFields";
import { toText } from "../model/fields";
import { useStudy } from "../state/StudyProvider";
import { CalculationGate } from "../ui/CalculationGate";
import { Notice } from "../ui/controls";
import { EntryRow } from "../ui/EntryRow";
import { EvidenceList } from "../ui/EvidenceList";
import { MassFigure } from "../ui/MassFigure";
import { StepFrame } from "../ui/StepFrame";

export function EvidenceStep() {
  const { draft } = useStudy().study;
  const result = evaluate(draft);
  const ok = result.status === "ok" ? result : null;
  const failed = ok?.evidence.filter(({ finding }) => finding === "not-met").length;
  const finding = failed
    ? `${failed} of ${ok?.evidence.length} checks are not met`
    : "No check has failed";
  const blocker = ok?.evidence.find((item) => item.blocksComparison);

  return (
    <StepFrame
      step="evidence"
      title={ok ? finding : "Evidence"}
      summary={[
        {
          label: "Takeoff mass",
          value: ok && `${toText(ok.takeoffKg, 2)} kg`,
        },
        { label: "Battery", value: ok && `${toText(ok.batteryKg, 2)} kg` },
        ...(ok?.energy.fuel
          ? [
              {
                label: "Fuel",
                value: `${toText(ok.energy.fuel.loadedKg, 2)} kg`,
              },
            ]
          : []),
        {
          label: "Stalling speed",
          value: ok && `${toText(ok.stallKmh, 1)} km/h`,
        },
      ]}
      rail={evidenceFields(draft).map((field) => (
        <EntryRow key={field.id} field={field} />
      ))}
    >
      {result.status === "ok" ? (
        <div className="flex flex-col gap-8">
          {blocker ? (
            <Notice>
              This design cannot be compared with others:{" "}
              {blocker.label.toLowerCase()} is not checked.
            </Notice>
          ) : null}
          <EvidenceList items={result.evidence} />
          <MassFigure items={result.items} />
          <p className="m-0 max-w-[68ch] text-copy leading-[1.6] text-ink-muted">
            {result.rounds === 0 ? (
              <>
                Using {selectedHardware(draft)?.name}. Installed mass includes
                one pack and one motor, propeller and controller per drive.
                Static test points cannot establish sustained thrust in flight.
              </>
            ) : (
              <>
                {result.energy.fuel ? "Mass, fuel" : "Mass"} and battery were
                solved together in {result.rounds} rounds, until the mass
                changed by less than one part in a billion.
              </>
            )}
          </p>
        </div>
      ) : (
        <CalculationGate result={result} />
      )}
    </StepFrame>
  );
}
