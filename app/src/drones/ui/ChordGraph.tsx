import type { Surface } from "../model/designFields";
import { toText } from "../model/fields";

const WIDTH = 268;
const HEIGHT = 96;

/** Chord from root to tip, against an ellipse of the same span and area. */
export function ChordGraph({ wing, areaM2 }: { wing: Surface; areaM2: number }) {
  const { stations } = wing;
  const root = stations[0];
  const tip = stations[stations.length - 1];
  const middle = (2 * areaM2) / (Math.PI * tip.y);
  const tallest = 1.08 * Math.max(middle, ...stations.map(({ chord }) => chord));
  const at = (y: number, chord: number) =>
    `${(y / tip.y) * WIDTH} ${HEIGHT * (1 - chord / tallest)}`;
  const ellipse = Array.from({ length: 41 }, (_, i) => {
    const angle = (i / 40) * (Math.PI / 2);
    return at(tip.y * Math.sin(angle), middle * Math.cos(angle));
  });
  return (
    <figure className="m-0">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT + 20}`}
        role="img"
        aria-label={`Chord falls from ${toText(root.chord, 3)} m at the root to ${toText(tip.chord, 3)} m at the tip`}
        className="block w-full"
        fill="none"
        fontSize="12"
      >
        <path d={`M0 ${HEIGHT}H${WIDTH}`} stroke="#14171a" strokeOpacity=".2" />
        <path
          d={`M${ellipse.join("L")}`}
          stroke="#8a8f96"
          strokeWidth="1.6"
          strokeDasharray="4 4"
        />
        <path
          d={`M${stations.map(({ y, chord }) => at(y, chord)).join("L")}`}
          stroke="#14171a"
          strokeWidth="2"
        />
        <g fill="#5a6068">
          <text y={HEIGHT + 16}>Root</text>
          <text x={WIDTH} y={HEIGHT + 16} textAnchor="end">
            Tip
          </text>
        </g>
      </svg>
      <figcaption className="mt-1.5 text-small text-ink-muted">
        Dashed: ellipse of equal area, the shape with the least induced drag.
      </figcaption>
    </figure>
  );
}
