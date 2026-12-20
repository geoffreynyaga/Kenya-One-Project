import { useState } from "react";

import { Hint } from "../../components/sheet/Hint";
import { SPAN } from "../model/designFields";
import { readText } from "../model/fields";
import { canResize, resizeWing } from "../model/resize";
import { useStudy } from "../state/StudyProvider";
import { Button } from "./controls";

/** Takes the whole aircraft to another span in one step. */
export function ResizeWing({ onResize }: { onResize: () => void }) {
  const { study, starts, update } = useStudy();
  const [text, setText] = useState("");
  const reading = readText(text, SPAN.schema);
  const locked = !canResize(study.draft, starts);
  const resize = () => {
    if (reading.status !== "ok" || locked) return;
    update((current) => ({
      ...current,
      draft: resizeWing(current.draft, starts, reading.value),
    }));
    setText("");
    onResize();
  };

  return (
    <div className="px-[18px] py-2">
      <div className="flex items-center gap-2">
        <label htmlFor="resize-span">
          Resize to span <span className="text-small text-ink-muted">[m]</span>
        </label>
        <Hint
          inputId="resize-span"
          spec={{
            label: "Resize to span",
            body: "The wing keeps its shape at the new span. Body, tail and part positions return to PROVISIONAL estimates for that wing. Locked entries stay as they are. Undo brings everything back.",
          }}
        />
        <input
          id="resize-span"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            resize();
          }}
          aria-invalid={reading.status === "invalid"}
          className="ml-auto w-[56px] border-b border-dashed border-rule bg-transparent pb-0.5 text-right font-medium text-ink outline-none focus:border-ink aria-[invalid=true]:border-accent aria-[invalid=true]:bg-accent-wash"
        />
        <Button
          disabled={reading.status !== "ok" || locked}
          onClick={resize}
        >
          Resize
        </Button>
      </div>
      {reading.status === "invalid" ? (
        <p className="mb-0 mt-1.5 text-small text-accent-dark">
          {reading.message}
        </p>
      ) : null}
      {locked ? (
        <p className="mb-0 mt-1.5 text-small text-ink-muted">
          Unlock the span and chords to resize.
        </p>
      ) : null}
    </div>
  );
}
