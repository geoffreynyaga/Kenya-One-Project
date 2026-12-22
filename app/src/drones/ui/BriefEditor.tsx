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
        <label htmlFor="brief" className="text-sheet text-ink">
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
          className={`font-mono text-meta ${
            changed ? "text-accent-dark" : "text-ink-faint"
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
        className="block w-full resize-y border border-rule bg-field px-[14px] py-3 text-[14px] leading-[1.6] text-ink outline-none focus:border-accent"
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
        <div className="mt-3 border-l-2 border-accent pl-3">
          <p className="m-0 font-mono text-micro text-accent-dark">
            PROVISIONAL · FROM YOUR BRIEF
          </p>
          <ul className="my-2 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-body text-ink-body">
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
