import type { ReactNode } from "react";

import { CarriedRow, EntryRow, type RowSpec } from "./EntryRow";
import type { HintSpec } from "./Hint";
import type { SheetEstimate } from "./SheetFrame";
import { ValueRow } from "./ValueRow";
import type { Waiting } from "./waiting";

/** The entries a sheet keeps, as its hook hands them over. */
export interface SheetEntries<Field extends string> {
  entryText: (field: Field) => string;
  /** Null once the entry can be used. */
  entryError: (field: Field) => string | null;
  setEntry: (field: Field, value: string) => void;
}

export type EntrySpec<Field extends string> = RowSpec & {
  field: Field;
  /** The sheet works without it. */
  optional?: boolean;
};

/** An entry whose only fault is that nobody has confirmed it. */
const isEstimate = (error: string | null) =>
  Boolean(error?.startsWith("Confirm"));

/** The entries that hold an estimate, and how to confirm each one. */
export const entryEstimates = <Field extends string>(
  sheet: SheetEntries<Field>,
  specs: readonly EntrySpec<Field>[]
): SheetEstimate[] =>
  specs
    .filter(({ field }) => isEstimate(sheet.entryError(field)))
    .map(({ field, label }) => ({
      label,
      confirm: () => sheet.setEntry(field, sheet.entryText(field)),
    }));

/** The entries on this sheet that still hold a result back. */
export const entryWaiting = <Field extends string>(
  sheet: SheetEntries<Field>,
  specs: readonly EntrySpec<Field>[]
): Waiting[] =>
  specs
    .filter(({ field }) => sheet.entryError(field))
    .map(({ label }) => ({ path: null, need: label }));

export function SheetEntry<Field extends string>({
  prefix,
  sheet,
  spec,
}: {
  prefix: string;
  sheet: SheetEntries<Field>;
  spec: EntrySpec<Field>;
}) {
  const { field } = spec;
  const text = sheet.entryText(field);
  const error = sheet.entryError(field);
  return (
    <EntryRow
      id={`${prefix}-${field}`}
      spec={spec}
      value={text}
      error={error}
      estimate={isEstimate(error)}
      onChange={(raw) => sheet.setEntry(field, raw)}
      onConfirm={() => sheet.setEntry(field, text)}
      placeholder={spec.optional ? "Not known" : undefined}
    />
  );
}

export interface CarriedSpec extends RowSpec {
  value: ReactNode;
  resolved: boolean;
  tag?: ReactNode;
}

/** Values other sheets own, listed for reference. */
export function CarriedList({
  prefix,
  specs,
}: {
  prefix: string;
  specs: readonly CarriedSpec[];
}) {
  return (
    <>
      {specs.map((spec) => (
        <CarriedRow
          key={spec.label}
          id={`${prefix}-carried-${spec.label.replace(/\W+/g, "-")}`}
          spec={spec}
          value={spec.value}
          confirmed={spec.resolved}
          tag={spec.tag}
        />
      ))}
    </>
  );
}

export type Reading = [label: string, value: string, cell: string, body: string];

/** Labelled figures, each with its formula and source behind the `?`. */
export function Readings({
  prefix,
  rows,
  formulas = {},
  origin,
}: {
  prefix: string;
  rows: readonly Reading[];
  formulas?: Record<string, string>;
  origin?: HintSpec["origin"];
}) {
  return (
    <dl className="m-0">
      {rows.map(([label, value, cell, body]) => (
        <ValueRow
          key={`${cell}-${label}`}
          id={`${prefix}-${cell}`}
          label={label}
          value={value}
          hint={{ body, cell, origin, formula: formulas[cell] }}
        />
      ))}
    </dl>
  );
}
