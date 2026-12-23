import { useState } from "react";

import { Hint } from "../../components/sheet/Hint";
import { BODY_SECTIONS, sectionsProblem } from "../model/bodySections";
import type { Body } from "../model/designFields";
import { toText } from "../model/fields";
import {
  addSection,
  editSection,
  isShaped,
  removeSection,
  sizeOf,
  type SectionSize,
} from "../model/sectionEdits";
import type { Draft } from "../model/study";
import { useStudy } from "../state/StudyProvider";
import { Button } from "./controls";
import { EstimateNote, useEstimate } from "./Estimate";

const ENTRIES: { key: keyof SectionSize; label: string; body: string }[] = [
  {
    key: "along",
    label: "Distance from nose",
    body: "From the front of the body back to this cross-section. The first and the last stay at the ends of the body.",
  },
  {
    key: "width",
    label: "Width",
    body: "Side to side, on the outside. The widest cross-section sets the body width.",
  },
  {
    key: "height",
    label: "Height",
    body: "Bottom to top, on the outside. The tallest cross-section sets the body height.",
  },
  {
    key: "radius",
    label: "Corner radius",
    body: "Radius of the four rounded corners. Zero is a square corner, and half the shorter side makes the ends fully round.",
  },
  {
    key: "centre",
    label: "Height of middle",
    body: "Middle of this cross-section above the wing root leading edge. Below it is negative. Raising the last ones sweeps the tail up.",
  },
];

/** A length in millimetres, taken when the person leaves it or presses Enter. */
function Millimetres({
  id,
  label,
  metres,
  readOnly,
  onChange,
}: {
  id: string;
  label: string;
  metres: number;
  readOnly: boolean;
  onChange: (metres: number) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const shown = toText(metres * 1000, 1);
  const value = Number(typed);
  const invalid =
    typed !== null && (typed.trim() === "" || !Number.isFinite(value));
  const finish = () => {
    if (typed !== null && !invalid && typed !== shown) onChange(value / 1000);
    setTyped(null);
  };
  return (
    <input
      id={id}
      aria-label={label}
      inputMode="decimal"
      autoComplete="off"
      readOnly={readOnly}
      value={typed ?? shown}
      aria-invalid={invalid}
      onChange={(event) => setTyped(event.target.value)}
      onBlur={finish}
      onKeyDown={(event) => {
        if (event.key === "Escape") setTyped(null);
        if (event.key !== "Enter") return;
        event.preventDefault();
        finish();
      }}
      className="w-[84px] border-b border-dashed border-rule bg-transparent pb-0.5 text-right text-copy font-medium text-ink outline-none read-only:border-transparent focus:border-ink aria-[invalid=true]:border-accent aria-[invalid=true]:bg-accent-wash"
    />
  );
}

/** One cross-section of the body at a time, by number from the nose. */
export function SectionPanel({
  body,
  index,
  onIndex,
}: {
  body: Body | null;
  index: number;
  onIndex: (index: number) => void;
}) {
  const { study, update } = useStudy();
  const { start, confirm, restore } = useEstimate(BODY_SECTIONS);
  const problem = start ? null : sectionsProblem(study.draft);

  if (!isShaped(body))
    return (
      <p className="m-0 text-accent-dark">
        {problem ?? "Enter the body size to draw its cross-sections."}
        {problem && restore ? (
          <button type="button" onClick={restore} className="ml-2 underline">
            Use estimate
          </button>
        ) : null}
      </p>
    );

  const last = body.sections.length - 1;
  const size = sizeOf(body, body.sections[index]);
  const change = (edit: (draft: Draft) => Draft) =>
    update((current) => ({ ...current, draft: edit(current.draft) }));
  const isEnd = index === 0 || index === last;

  return (
    <>
      <div className="mb-1 flex items-center justify-between">
        <Button
          aria-label="Previous cross-section"
          disabled={index === 0}
          onClick={() => onIndex(index - 1)}
        >
          ←
        </Button>
        <span className="font-medium text-ink">
          {index + 1} of {last + 1}
        </span>
        <Button
          aria-label="Next cross-section"
          disabled={index === last}
          onClick={() => onIndex(index + 1)}
        >
          →
        </Button>
      </div>
      {ENTRIES.map(({ key, label, body: about }) => (
        <div
          key={key}
          className="flex items-center justify-between gap-3 py-1.5"
        >
          <span className="flex items-center gap-2">
            {label} <span className="text-small text-ink-muted">[mm]</span>
            <Hint inputId={`section-${key}`} spec={{ label, body: about }} />
          </span>
          <Millimetres
            key={index}
            id={`section-${key}`}
            label={label}
            metres={size[key]}
            readOnly={key === "along" && isEnd}
            onChange={(metres) =>
              change((draft) =>
                editSection(draft, body, index, { [key]: metres })
              )
            }
          />
        </div>
      ))}
      <div className="mt-2 flex gap-2">
        <Button
          disabled={index === last}
          onClick={() => {
            change((draft) => addSection(draft, body, index));
            onIndex(index + 1);
          }}
        >
          Add after this
        </Button>
        <Button
          disabled={isEnd}
          onClick={() => {
            change((draft) => removeSection(draft, body, index));
            onIndex(index - 1);
          }}
        >
          Remove
        </Button>
      </div>
      {start ? (
        <EstimateNote
          label={BODY_SECTIONS.label}
          basis={start.basis}
          onConfirm={confirm}
        />
      ) : null}
    </>
  );
}
