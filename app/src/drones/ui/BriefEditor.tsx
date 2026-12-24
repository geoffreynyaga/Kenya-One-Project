import { useState } from "react";

import { Hint } from "../../components/sheet/Hint";
import { writeChoices } from "../model/fields";
import { briefSuggestions } from "../model/onboarding";
import { BRIEF_ID } from "../model/missionFields";
import { useStudy } from "../state/StudyProvider";
import { Button } from "./controls";

/** Free text with an explicit apply, so a cancelled edit changes nothing. */
export function BriefEditor() {
  const { study, update } = useStudy();
  const applied = study.draft.choices[BRIEF_ID] ?? "";
  const [text, setText] = useState(applied);
  const changed = text !== applied;
  const suggestions = changed ? [] : briefSuggestions(study.draft);

  let status = "Optional";
  if (changed) status = "Edited, not applied";
  else if (applied) status = "Confirmed";

  return (
    <div className="max-w-[860px]">
      <div className="mb-[14px] flex items-center gap-3">
        <label htmlFor="brief" className="text-lead font-semibold text-ink">
          Brief
        </label>
        <Hint
          inputId="brief"
          spec={{
            label: "Brief",
            body: "Describe the route and payload. After you apply the brief, review any recognized phrases before using them. Existing entries stay unchanged.",
          }}
        />
        <span
          role="status"
          className={`text-small ${
            changed ? "text-attention-line" : "text-ink-muted"
          }`}
        >
          {status}
        </span>
      </div>
      <textarea
        id="brief"
        rows={2}
        placeholder="Carry 5 kg, fly 20 km each way on the same battery. Hand launch."
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="studio-panel block w-full resize-y px-3.5 py-3 text-copy text-ink outline-none focus:ring-2 focus:ring-ink"
      />
      {changed ? (
        <div className="mt-3 flex gap-2">
          <Button
            primary
            onClick={() =>
              update((current) => ({
                ...current,
                draft: writeChoices(current.draft, { [BRIEF_ID]: text }),
              }))
            }
          >
            Apply brief
          </Button>
          <Button onClick={() => setText(applied)}>Cancel edit</Button>
        </div>
      ) : null}
      {suggestions.length > 0 && (
        <div className="mt-3 rounded-lg bg-attention-wash px-5 py-4">
          <h2 className="m-0 text-[16px] font-semibold text-ink">
            Suggested from your brief
          </h2>
          <ul className="my-2 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-copy text-ink-body">
            {suggestions.map(({ id, label, display }) => (
              <li key={id}>
                {label}{" "}
                <strong className="font-medium text-ink">{display}</strong>
              </li>
            ))}
          </ul>
          <Button
            onClick={() =>
              update((current) => ({
                ...current,
                draft: writeChoices(
                  current.draft,
                  Object.fromEntries(
                    briefSuggestions(current.draft).map(({ id, value }) => [
                      id,
                      value,
                    ])
                  )
                ),
              }))
            }
          >
            Confirm suggested entries
          </Button>
        </div>
      )}
    </div>
  );
}
