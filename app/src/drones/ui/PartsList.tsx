import { toText } from "../model/fields";
import { pointMass } from "../model/packaging";
import type { Part } from "../model/equipment";
import { LEGEND, PROPELLER } from "./equipmentLegend";

export const massLabel = (kg: number | null) => {
  if (kg === null) return "Not known";
  return kg >= 1 ? `${toText(kg, 2)} kg` : `${toText(kg * 1000, 1)} g`;
};

/** Every part in its colour on the drawing, with its share of the mass. */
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
  const heaviest = Math.max(...parts.map(({ kg }) => kg ?? 0)) || 1;
  const status = (part: Part) => {
    if (part.invalid) return "Invalid position";
    if (flagged.includes(part.id)) return "Check clearance";
    return part.sizeMm || pointMass(part) ? null : "Estimated size";
  };
  return (
    <>
      <ul aria-label="Parts" className="m-0 -mx-2 list-none p-0">
        {parts.map((part) => {
          const note = status(part);
          return (
            <li key={part.id}>
              <button
                type="button"
                aria-pressed={part.id === selected}
                onClick={() => onSelect(part.id)}
                className="grid w-full grid-cols-[10px_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 rounded-md px-2 py-1.5 text-left hover:bg-studio-fill focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink aria-pressed:bg-studio-fill aria-pressed:font-medium aria-pressed:text-ink"
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-[2px]"
                  style={{ background: LEGEND[part.kind].color }}
                />
                <span className="truncate">{part.name}</span>
                <span className="text-ink">
                  {part.kg === null ? null : massLabel(part.kg)}
                </span>
                {note ? (
                  <span
                    className={`col-span-2 col-start-2 text-small font-normal ${
                      part.invalid || flagged.includes(part.id)
                        ? "text-accent-dark"
                        : "text-attention-line"
                    }`}
                  >
                    {note}
                  </span>
                ) : null}
                <span
                  aria-hidden="true"
                  className="col-span-2 col-start-2 h-0.5 rounded-full bg-[#b9bcc0]"
                  style={{ width: `${((part.kg ?? 0) / heaviest) * 100}%` }}
                />
              </button>
            </li>
          );
        })}
      </ul>
      <ul
        aria-label="Other marks on the drawing"
        className="m-0 mt-2 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-small text-ink-muted [&>li]:flex [&>li]:items-center [&>li]:gap-1.5"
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
