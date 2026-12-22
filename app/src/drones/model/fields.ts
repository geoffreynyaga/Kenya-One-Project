import type { Draft } from "./study";

interface FieldBase {
  id: string;
  label: string;
  /** The step that owns this field, as a path under the study. */
  step: string;
  /** What the quantity is, in terms that need no other document. */
  hint: string;
}

export interface ChoiceOption {
  value: string;
  label: string;
  note: string;
}

export interface ChoiceField extends FieldBase {
  kind: "choice";
  options: readonly ChoiceOption[];
}

export type FieldSpec = ChoiceField;

/** The confirmed option for `field`, or null when there is none to rely on. */
export function readChoice(draft: Draft, field: ChoiceField): string | null {
  const value = draft.choices[field.id];
  if (value === undefined || draft.provisional.includes(field.id)) return null;
  return field.options.some((option) => option.value === value) ? value : null;
}

export function optionLabel(field: ChoiceField, value: string | null): string {
  const option = field.options.find((item) => item.value === value);
  return option?.label ?? "Not chosen";
}

/** Writes entries. Whatever a person enters is no longer provisional. */
export function writeChoices(
  draft: Draft,
  changes: Record<string, string>
): Draft {
  return {
    ...draft,
    choices: { ...draft.choices, ...changes },
    provisional: draft.provisional.filter((id) => !(id in changes)),
  };
}
