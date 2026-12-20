import { geometryOf } from "../model/designFields";
import { equipment, setupId } from "../model/equipment";
import { useAtomValue } from "jotai";
import { assemblyAtom, flightDraftAtom } from "../state/studySession";
import { writeChoices } from "../model/fields";
import { clashes } from "../model/packaging";
import { useStudy } from "../state/StudyProvider";
import { CadExport } from "./CadExport";
import { HardwarePicker } from "./HardwarePicker";

export function AssemblyRail() {
  const {
    study: { draft },
    update,
  } = useStudy();
  const result = useAtomValue(assemblyAtom);
  const flightDraft = useAtomValue(flightDraftAtom);
  const ok = result.status === "ok" ? result : null;
  const exact = geometryOf(draft);
  const parts = equipment(draft, exact, ok);
  const confirmed = draft.choices.equipmentSetup === setupId(draft);
  const hits = clashes(draft, exact, parts);
  const write = (choices: Record<string, string>) =>
    update((current) => ({
      ...current,
      draft: writeChoices(current.draft, choices),
    }));
  const issues = [
    ...hits.map((h) => h.message),
    ...(!confirmed ? ["Equipment setup needs confirmation."] : []),
    ...(ok
      ? ok.evidence
          .filter((e) => e.finding !== "met")
          .map((e) => e.label + " · " + e.detail)
      : ["Mass, energy and flight checks unresolved."]),
  ];

  return (
    <div className="px-[18px] py-2">
      <HardwarePicker
        draft={draft}
        flightDraft={flightDraft}
        result={ok}
        write={write}
      />
      <CadExport draft={draft} geometry={exact} parts={parts} issues={issues} />
    </div>
  );
}
