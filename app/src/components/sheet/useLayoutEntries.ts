import { useAtomValue, useSetAtom } from "jotai";
import { useState } from "react";
import {
  clearLayoutInputsAtom,
  layoutInputsAtom,
  type LayoutInputKey,
  parseLayoutInputText,
  setLayoutInputAtom,
} from "../../domain/layoutInputs";

/** Only a deliberate confirmation or a valid edit publishes a dimension.
 * Existing local values have no record of whether they were ever chosen. */
export function useLayoutEntries<K extends LayoutInputKey>(
  keys: readonly K[],
  withdraw?: () => void
) {
  const inputs = useAtomValue(layoutInputsAtom);
  const set = useSetAtom(setLayoutInputAtom);
  const clear = useSetAtom(clearLayoutInputsAtom);
  const [drafts, edit] = useState<Partial<Record<K, string>>>({});
  function entry(key: K, legacy: number) {
    const draft = drafts[key];
    const value = draft ?? String(inputs[key] ?? legacy);
    const parsed = parseLayoutInputText(key, value);
    return {
      value,
      error: parsed.ok ? null : parsed.error,
      estimate: draft === undefined && inputs[key] === undefined,
      onChange(raw: string) {
        withdraw?.();
        edit((previous) => ({ ...previous, [key]: raw }));
        const next = parseLayoutInputText(key, raw);
        set({ key, value: next.ok ? next.value : null });
      },
      onBlur(raw: string) {
        if (parseLayoutInputText(key, raw).ok) {
          edit((previous) => ({ ...previous, [key]: undefined }));
        }
      },
      onConfirm() {
        if (parsed.ok) set({ key, value: parsed.value });
      },
    };
  }
  return {
    inputs,
    entry,
    reset() {
      edit({});
      clear(keys);
    },
  };
}
