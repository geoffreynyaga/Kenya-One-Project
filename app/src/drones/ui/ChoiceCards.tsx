import type { ReactNode } from "react";

import { Hint } from "../../components/sheet/Hint";
import { readChoice, writeChoices, type ChoiceField } from "../model/fields";
import { useStudy } from "../state/StudyProvider";

/**
 * One choice field as a radio group. Arrow keys move between options. Pass
 * `drawing` for illustrated cards.
 */
export function ChoiceCards({
  field,
  drawing,
  defaultsFor,
  className = "grid grid-cols-2 gap-[14px]",
}: {
  field: ChoiceField;
  defaultsFor?: (value: string) => Record<string, string>;
  drawing?: (value: string) => ReactNode;
  className?: string;
}) {
  const { study, update } = useStudy();
  const selected = readChoice(study.draft, field);

  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-[14px] flex items-center gap-3 p-0 text-lead font-semibold text-ink">
        {field.label}
        <Hint
          inputId={field.id}
          spec={{ label: field.label, body: field.hint }}
        />
        {selected ? null : (
          <span className="text-small font-normal text-attention-line">
            Choose one
          </span>
        )}
      </legend>
      <div className={className}>
        {field.options.map((option) => (
          <label
            key={option.value}
            className="relative studio-panel flex cursor-pointer flex-col px-3.5 pb-3 pt-3 hover:bg-white has-[:checked]:bg-white has-[:checked]:ring-2 has-[:checked]:ring-ink has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink"
          >
            <input
              type="radio"
              className="sr-only"
              name={field.id}
              value={option.value}
              checked={selected === option.value}
              onChange={() =>
                update((current) => ({
                  ...current,
                  draft: writeChoices(current.draft, {
                    ...defaultsFor?.(option.value),
                    [field.id]: option.value,
                  }),
                }))
              }
            />
            {drawing?.(option.value)}
            <span className="text-copy font-medium text-ink">{option.label}</span>
            <span className="mt-0.5 text-small text-ink-muted">
              {option.note}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
