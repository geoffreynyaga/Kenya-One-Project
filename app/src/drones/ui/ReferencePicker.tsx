import { readChoice, writeChoices } from "../model/fields";
import { LAYOUT } from "../model/layoutFields";
import { AIRFRAMES, referenceOf } from "../model/referenceAirframes";
import { useStudy } from "../state/StudyProvider";

export function ReferencePicker() {
  const {
    study: { draft },
    update,
  } = useStudy();
  if (readChoice(draft, LAYOUT) !== "conventional") return null;
  const selected = referenceOf(draft);
  return (
    <div className="mb-3 text-body">
      <label className="flex flex-wrap items-center gap-3">
        Starting geometry
        <select
          className="border-b border-rule bg-field px-2 py-1 text-ink"
          value={selected?.id ?? "mission"}
          onChange={(event) => {
            const referenceAirframe = event.target.value;
            update((current) => ({
              ...current,
              draft: writeChoices(current.draft, { referenceAirframe }),
            }));
          }}
        >
          {AIRFRAMES.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} · {a.span.toFixed(2)} m span
            </option>
          ))}
          <option value="mission">Estimate from mission</option>
        </select>
      </label>
      <p className="mb-0 mt-2 text-ink-muted">
        Only provisional dimensions change.{" "}
        {selected && (
          <>
            The model approximates {selected.name} with one body and one fin.
            Keane et al., Tables {selected.tables}.
          </>
        )}
      </p>
    </div>
  );
}
