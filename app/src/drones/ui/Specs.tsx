import type { ReactNode } from "react";

import { toText } from "../model/fields";
import type { Point } from "../model/mesh";
import { massLabel } from "./PartsList";

export interface Spec {
  label: string;
  value: ReactNode;
  /** Mass and size, shown under the value. */
  note?: string;
}

/** Mass and outside dimensions of one item in words. */
export const massAndSize = (kg: number, sizeMm: Point) =>
  `${massLabel(kg)}, ${sizeMm.map((side) => toText(side, 1)).join(" × ")} mm`;

/** What the maker says a product suits, then its figures. */
export function Specs({ about, rows }: { about?: string; rows: Spec[] }) {
  return (
    <>
      {about ? (
        <p className="m-0 mt-2.5 text-small text-ink-body">{about}</p>
      ) : null}
      <dl className="m-0 mt-2.5 flex flex-col gap-1 text-small [&>div]:flex [&>div]:justify-between [&>div]:gap-3 [&_dd]:m-0 [&_dd]:text-right [&_dd]:text-ink [&_dt]:shrink-0 [&_dt]:text-ink-muted">
        {rows.map(({ label, value, note }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {value}
              {note ? (
                <span className="block text-ink-muted">{note}</span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
