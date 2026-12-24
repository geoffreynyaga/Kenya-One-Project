import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useState } from "react";

import {
  confirmQuantitiesAtom,
  ProvisionalAtom,
  quantityStatusesAtom,
} from "../../domain/atoms";
import { EntryRow, type RowSpec } from "./EntryRow";
import type { SheetEstimate } from "./SheetFrame";

export interface SeedRowSpec extends RowSpec {
  /** The shared quantity key, as used by `quantityStatusesAtom`. */
  quantityKey: string;
  /** The provisional atom holding the value. */
  atom: ProvisionalAtom;
}

/**
 * A shared quantity no sheet owns yet. It stays an estimate, and holds back
 * every result that needs it, until someone confirms or replaces it here.
 */
export function SeedRow({
  spec,
  idPrefix,
}: {
  spec: SeedRowSpec;
  idPrefix: string;
}) {
  const [value, setValue] = useAtom(spec.atom);
  const statuses = useAtomValue(quantityStatusesAtom);
  const confirmQuantities = useSetAtom(confirmQuantitiesAtom);
  const [draft, setDraft] = useState<string | null>(null);

  const text = draft ?? String(value);
  const invalid = text.trim() === "" || !Number.isFinite(Number(text));

  return (
    <EntryRow
      id={`${idPrefix}-${spec.quantityKey}`}
      spec={spec}
      value={text}
      error={invalid ? "Enter a number." : null}
      estimate={!invalid && statuses[spec.quantityKey] !== "confirmed"}
      onConfirm={() => confirmQuantities([spec.quantityKey])}
      onChange={(raw) => {
        setDraft(raw);
        const next = Number(raw);
        if (raw.trim() === "" || !Number.isFinite(next)) return;
        // Writing through the provisional atom is what confirms it.
        setValue(next);
      }}
    />
  );
}

/** The seeds still standing in, and how to confirm each one. */
export function useSeedEstimates(specs: readonly SeedRowSpec[]): SheetEstimate[] {
  const statuses = useAtomValue(quantityStatusesAtom);
  const confirmQuantities = useSetAtom(confirmQuantitiesAtom);
  return specs
    .filter(({ quantityKey }) => statuses[quantityKey] !== "confirmed")
    .map(({ label, quantityKey }) => ({
      label,
      confirm: () => confirmQuantities([quantityKey]),
    }));
}
