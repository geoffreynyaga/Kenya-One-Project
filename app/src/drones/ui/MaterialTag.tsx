import { useId } from "react";

import { coveringOf } from "../model/materials";

/** One drawing hatch, as marks in a 6 by 6 tile. */
const HATCHES = {
  carbon: <path d="M0 0H3V3H0ZM3 3H6V6H3Z" fill="currentColor" />,
  foam: (
    <path
      d="M1.5 1.5h.01M4.5 4.5h.01"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  ),
  woven: <path d="M0 1.5H6M1.5 0V6" stroke="currentColor" strokeWidth="0.9" />,
  wood: <path d="M0 1.5H6M0 4.5H6" stroke="currentColor" strokeWidth="0.9" />,
  metal: <path d="M0 6L6 0" stroke="currentColor" strokeWidth="0.9" />,
};

type Hatch = keyof typeof HATCHES;

function hatchesOf(material: string): Hatch[] {
  const found = (["carbon", "foam"] as const).filter((name) =>
    material.includes(name)
  );
  if (found.length) return found;
  const covering = coveringOf(material);
  return [covering === "wood" || covering === "metal" ? covering : "woven"];
}

/** Names what an airframe is made of, beside the hatch a drawing uses for it. */
export function MaterialTag({ material }: { material: string }) {
  const id = useId();
  return (
    <span className="inline-flex items-center gap-1.5 text-small text-ink-body">
      {hatchesOf(material).map((hatch) => (
        <svg
          key={hatch}
          viewBox="0 0 12 12"
          aria-hidden="true"
          className="h-3 w-3 shrink-0 text-ink"
        >
          <pattern
            id={`${id}${hatch}`}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
          >
            {HATCHES[hatch]}
          </pattern>
          <rect
            x="0.5"
            y="0.5"
            width="11"
            height="11"
            fill={`url(#${id}${hatch})`}
            stroke="currentColor"
          />
        </svg>
      ))}
      <span className="first-letter:uppercase">{material}</span>
    </span>
  );
}
