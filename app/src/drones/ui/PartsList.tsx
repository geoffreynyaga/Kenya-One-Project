import { toText } from "../model/fields";
import { pointMass } from "../model/packaging";
import type { Part } from "../model/equipment";
import { LEGEND, PROPELLER } from "./equipmentLegend";

export const massLabel = (kg: number | null) => {
  if (kg === null) return "Not known";
  return kg >= 1 ? `${toText(kg, 2)} kg` : `${toText(kg * 1000, 1)} g`;
};

/** Every part in its colour on the drawing, with its mass. */
export function PartsList({
  parts,
  selected,
  flagged,
  cg,
  onSelect,
}: {
  parts: Part[];
  selected: string;
  /** Parts that fail a clearance check. */
  flagged: string[];
  /** Whether the centre of gravity is drawn. */
  cg: boolean;
  onSelect: (id: string) => void;
}) {
  const status = (part: Part) => {
    if (part.invalid) return "Invalid position";
    if (flagged.includes(part.id)) return "Check clearance";
    return null;
  };
  const estimated = (part: Part) => !part.sizeMm && !pointMass(part);
  return (
    <>
      <ul aria-label="Parts" className="m-0 list-none p-0">
        {parts.map((part) => {
          const note = status(part);
          return (
            <li key={part.id}>
              <button
                type="button"
                aria-pressed={part.id === selected}
                onClick={() => onSelect(part.id)}
                className="grid w-full grid-cols-[10px_minmax(0,1fr)_auto] items-center gap-x-2 rounded px-1.5 py-[3px] text-left hover:bg-studio-fill focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink aria-pressed:bg-studio-fill aria-pressed:font-medium aria-pressed:text-ink"
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-[2px]"
                  style={
                    estimated(part)
                      ? { border: `1px dashed ${LEGEND[part.kind].color}` }
                      : { background: LEGEND[part.kind].color }
                  }
                />
                <span className="truncate" title={part.name}>
                  {part.name}
                  {estimated(part) ? (
                    <span className="sr-only">, estimated size</span>
                  ) : null}
                </span>
                <span className="text-ink">
                  {part.kg === null ? null : massLabel(part.kg)}
                </span>
                {note ? (
                  <span className="col-span-2 col-start-2 font-normal text-accent-dark">
                    {note}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
      <ul
        aria-label="Other marks on the drawing"
        className="m-0 mb-1 mt-1.5 flex list-none flex-wrap gap-x-3 gap-y-0.5 px-1.5 py-0 text-ink-muted [&>li]:flex [&>li]:items-center [&>li]:gap-1.5"
      >
        <li>
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-[2px]"
            style={{ background: PROPELLER.color }}
          />
          Propeller
        </li>
        {parts.some((part) => !part.sizeMm && part.estimate) ? (
          <li>
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 border border-dashed border-ink"
            />
            Estimated size
          </li>
        ) : null}
        {cg ? (
          <li>
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full bg-[conic-gradient(#fff_25%,#14171a_0_50%,#fff_0_75%,#14171a_0)] ring-1 ring-ink"
            />
            Centre of gravity
          </li>
        ) : null}
      </ul>
    </>
  );
}
