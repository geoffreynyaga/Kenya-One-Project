import { flightEnergy, type EnergyResult } from "../model/energy";
import { ENERGY_FIELDS } from "../model/energyFields";
import { toText } from "../model/fields";
import { blockedBy, heaviestPayload, type Blocked, type Failed } from "../model/inputs";
import { firstEstimate } from "../model/sizing";
import type { Draft } from "../model/study";
import { durationLabel } from "../model/timeFields";
import { useStudy } from "../state/StudyProvider";
import { BatteryFigure } from "../ui/BatteryFigure";
import { CalculationGate } from "../ui/CalculationGate";
import { CheckList } from "../ui/CheckList";
import { Notice } from "../ui/controls";
import { EntryRow } from "../ui/EntryRow";
import { PhaseTable } from "../ui/PhaseTable";
import { SheetFrame } from "../ui/SheetFrame";

function energyOf(draft: Draft): EnergyResult | Blocked | Failed {
  const blocked = blockedBy(draft, ENERGY_FIELDS);
  if (blocked) return blocked;
  const mass = firstEstimate(draft);
  return mass.status === "ok"
    ? flightEnergy(draft, mass.loadedKg - heaviestPayload(draft), mass.batteryKg)
    : mass;
}

export function EnergyStep() {
  const { draft } = useStudy().study;
  const result = energyOf(draft);
  const ok = result.status === "ok" ? result : null;
  const drawn = ok && Math.max(...ok.packs.map(({ drawnWh }) => drawnWh));

  return (
    <SheetFrame
      step="energy"
      title="Energy"
      summary={[
        {
          label: "Battery used",
          value:
            ok && drawn !== null
              ? `${toText((drawn / ok.usableWh) * 100, 0)}%`
              : null,
        },
        {
          label: "Energy from one charge",
          value: drawn === null ? null : `${Math.round(drawn)} Wh`,
        },
        { label: "Flight time", value: ok && durationLabel(ok.minutes) },
      ]}
      rail={ENERGY_FIELDS.map((field) => (
        <EntryRow key={field.id} field={field} />
      ))}
    >
      {result.status === "ok" ? (
        <div className="flex flex-col gap-6">
          {result.gaps.length ? (
            <Notice>
              Not included, because no method here covers it:{" "}
              {result.gaps.join(", ").toLowerCase()}. The battery needs more
              than is shown.
            </Notice>
          ) : null}
          <BatteryFigure result={result} />
          <CheckList checks={result.checks} />
          <PhaseTable phases={result.packs.flatMap(({ phases }) => phases)} />
        </div>
      ) : (
        <CalculationGate result={result} />
      )}
    </SheetFrame>
  );
}
