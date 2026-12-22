import type { Part } from "../model/equipment";
import { LEGEND, PROPELLER, type LegendEntry } from "./equipmentLegend";

export function Swatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2.5 w-2.5 shrink-0 rounded-[2px] ring-1 ring-black/25"
      style={{ background: color }}
    />
  );
}

/** The colour of every kind of part in view. Choosing one selects it. */
export function LegendPanel({
  parts,
  selected,
  cg,
  onSelect,
}: {
  parts: Part[];
  selected: string;
  /** Whether the centre of gravity is drawn. */
  cg: boolean;
  onSelect: (id: string) => void;
}) {
  const rows = new Map<string, { entry: LegendEntry; ids: string[] }>();
  const put = (entry: LegendEntry, id: string) => {
    const row = rows.get(entry.label) ?? { entry, ids: [] };
    rows.set(entry.label, { entry, ids: [...row.ids, id] });
  };
  for (const part of parts) {
    put(LEGEND[part.kind], part.id);
    if (part.kind === "motor") put(PROPELLER, part.id);
  }
  return (
    <ul
      aria-label="Colour legend"
      className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 border-t border-white/15 px-4 py-2.5 text-body"
    >
      {[...rows.values()].map(({ entry, ids }) => (
        <li key={entry.label}>
          <button
            type="button"
            aria-pressed={ids.includes(selected)}
            className="flex items-center gap-2 py-0.5 underline-offset-4 hover:underline aria-pressed:underline"
            onClick={() =>
              onSelect(ids[(ids.indexOf(selected) + 1) % ids.length])
            }
          >
            <Swatch color={entry.color} />
            {entry.label}
            {ids.length > 1 && (
              <span className="font-mono text-note text-white/70">
                × {ids.length}
              </span>
            )}
          </button>
        </li>
      ))}
      {cg && (
        <li className="flex items-center gap-2 py-0.5">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 rounded-full bg-[conic-gradient(#fff_25%,#000_0_50%,#fff_0_75%,#000_0)] ring-1 ring-white"
          />
          Centre of gravity
        </li>
      )}
      {parts.some((part) => !part.sizeMm && part.estimate) && (
        <li className="flex items-center gap-2 py-0.5 text-[#ffc9a3]">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 border border-dashed border-current"
          />
          Dashed box · PROVISIONAL size
        </li>
      )}
    </ul>
  );
}
