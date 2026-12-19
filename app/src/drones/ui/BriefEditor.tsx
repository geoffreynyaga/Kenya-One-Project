import { useState } from "react";

import { Hint } from "../../components/sheet/Hint";
import { writeChoices } from "../model/fields";
import { BRIEF_ID } from "../model/missionFields";
import { useStudy } from "../state/StudyProvider";
import { Button } from "./controls";

/** Free text with an explicit apply, so a cancelled edit changes nothing. */
export function BriefEditor() {
  const { study, update } = useStudy();
  const applied = study.draft.choices[BRIEF_ID] ?? "";
  const [text, setText] = useState(applied);
  const changed = text !== applied;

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
            body: "Your own description of the flight, kept as a note. Later steps do not read numbers out of it.",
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
        rows={4}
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
    </div>
  );
}
