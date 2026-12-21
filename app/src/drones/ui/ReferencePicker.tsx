import { isLocked, readChoice, writeChoices } from "../model/fields";
import { LAYOUT } from "../model/layoutFields";
import { referenceOptions } from "../model/onboarding";
import { commercialOf, referenceOf } from "../model/referenceAirframes";
import { useStudy } from "../state/StudyProvider";
import { SELECT } from "./controls";

export function ReferencePicker() {
  const {
    study: { draft },
    update,
  } = useStudy();
  if (readChoice(draft, LAYOUT) !== "conventional") return null;
  const selected = referenceOf(draft);
  const craft = commercialOf(draft);
  const { options, first } = referenceOptions(draft);
  const conflicts = options.find(
    ({ frame }) => frame.id === selected?.id
  )?.reasons;
  return (
    <div className="px-[18px] py-2">
      <label className="flex flex-col gap-1.5">
        Starting geometry
        <select
          className={`w-full ${SELECT}`}
          disabled={isLocked(draft, "referenceAirframe")}
          value={selected?.id ?? craft?.id ?? "mission"}
          onChange={(event) => {
            const referenceAirframe = event.target.value;
            update((current) => ({
              ...current,
              draft: writeChoices(current.draft, { referenceAirframe }),
            }));
          }}
        >
          {craft ? (
            <option value={craft.id}>
              {craft.name} · {craft.spanM.toFixed(2)} m span
            </option>
          ) : null}
          {options.map(({ frame: a, reasons }) => (
            <option key={a.id} value={a.id}>
              {a.name} · {a.span.toFixed(2)} m span
              {reasons.length ? " · outside limits" : ""}
            </option>
          ))}
          <option value="mission">Estimate from mission</option>
        </select>
      </label>
      {conflicts?.length ? (
        <p className="mb-0 mt-2 text-accent-dark">
          {conflicts.join(" ")}
          {first ? ` Try ${first.name}.` : " Adjust the dimensions in Design."}
        </p>
      ) : null}
      <p className="mb-0 mt-2 text-small text-ink-muted">
        Only provisional dimensions change.{" "}
        {selected && (
          <>
            The model approximates {selected.name} with one body and one fin.
            Keane et al., Tables {selected.tables}.
          </>
        )}
        {craft?.drawn}
      </p>
    </div>
  );
}
