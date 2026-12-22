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
import { SheetFrame } from "../ui/SheetFrame";

export function EvidenceStep() {
  const { draft } = useStudy().study;
  const result = evaluate(draft);
  const ok = result.status === "ok" ? result : null;
  const blocker = ok?.evidence.find((item) => item.blocksComparison);

  return (
    <SheetFrame
      step="evidence"
      title="Evidence"
      summary={[
        {
          label: "Take-off mass",
          value: ok && `${toText(ok.takeoffKg, 2)} kg`,
        },
        { label: "Battery", value: ok && `${toText(ok.batteryKg, 2)} kg` },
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
          <p className="m-0 max-w-[68ch] text-value leading-[1.6] text-ink-muted">
            {result.rounds === 0 ? (
              <>
                Using {selectedHardware(draft)?.name}. Installed mass includes
                one pack and one motor, propeller and controller per drive.
                Static test points cannot establish sustained thrust in flight.
              </>
            ) : (
              <>
                Mass and battery were solved together in {result.rounds} rounds,
                until the mass changed by less than one part in a billion.
              </>
            )}
          </p>
        </div>
      ) : (
        <CalculationGate result={result} />
      )}
    </SheetFrame>
  );
}
