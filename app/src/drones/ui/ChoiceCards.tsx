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
      <legend className="mb-[14px] flex items-center gap-3 p-0 text-sheet font-normal text-ink">
        {field.label}
        <Hint
          inputId={field.id}
          spec={{ label: field.label, body: field.hint }}
        />
        {selected ? null : (
          <span className="font-mono text-meta text-accent-dark">
            Choose one
          </span>
        )}
      </legend>
      <div className={className}>
        {field.options.map((option) => (
          <label
            key={option.value}
            className="relative flex cursor-pointer flex-col border border-rule bg-field px-[14px] pb-[13px] pt-3 transition-[border-color,box-shadow] hover:border-ink has-[:checked]:border-ink has-[:checked]:shadow-[inset_3px_0_0_#e8452b,0_0_0_1px_#14171a] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent"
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
            <span className="text-[14px] text-ink">{option.label}</span>
            <span className="mt-1 text-body text-ink-muted">
              {option.note}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
