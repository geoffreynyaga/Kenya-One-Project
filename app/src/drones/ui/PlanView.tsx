import type { Geometry } from "../model/designFields";

const PADDING = 1.06;
/** Height of the drawing over its width. */
const PROPORTION = 0.75;

/** Half of the drawing width, in metres, that `geometry` fits inside. */
export function planReach({ wing, surfaces, body }: Geometry): number {
  const parts = [wing, ...surfaces].filter((part) => part !== null);
  const xs = parts.flatMap(({ stations }) =>
    stations.flatMap(({ x, chord }) => [x, x + chord])
  );
  if (body) xs.push(body.noseX, body.noseX + body.length);
  const ys = parts
    .filter(({ vertical }) => !vertical)
    .flatMap(({ stations }) => stations.map(({ y }) => y));
  return (
    Math.max(
      ...ys,
      (Math.max(...xs) - Math.min(...xs)) / 2 / PROPORTION,
      0
    ) * PADDING
  );
}

/**
 * The aircraft from above in a drawing of half-width `reach` metres. Give
 * several views the same reach to compare their sizes.
 */
export function PlanView({
  geometry,
  reach,
  label,
}: {
  geometry: Geometry;
  reach: number;
  label: string;
}) {
  const { wing, surfaces, body } = geometry;
  if (!wing)
    return (
      <div className="flex aspect-[4/3] items-center justify-center text-copy text-ink-muted">
        No dimensions yet
      </div>
    );
  const parts = [...surfaces, wing].filter(({ vertical }) => !vertical);
  const xs = parts.flatMap(({ stations }) =>
    stations.flatMap(({ x, chord }) => [x, x + chord])
  );
  if (body) xs.push(body.noseX, body.noseX + body.length);
  const middle = (Math.max(...xs) + Math.min(...xs)) / 2;
  const height = reach * PROPORTION;
  return (
    <svg
      viewBox={`${-reach} ${middle - height} ${2 * reach} ${2 * height}`}
      role="img"
      aria-label={label}
      className="block w-full overflow-visible"
      fill="#fbfaf6"
      stroke="#14171a"
      strokeWidth="1.2"
      strokeLinejoin="round"
    >
      {parts.map(({ id, stations }) => {
        const right = [
          ...stations.map(({ x, y }) => [y, x]),
          ...stations.map(({ x, y, chord }) => [y, x + chord]).reverse(),
        ];
        const left = right.map(([y, x]) => [-y, x]).reverse();
        return (
          <path
            key={id}
            vectorEffect="non-scaling-stroke"
            d={`M${[...right, ...left].map((point) => point.join(" ")).join("L")}Z`}
          />
        );
      })}
      {body ? (
        <ellipse
          vectorEffect="non-scaling-stroke"
          cx="0"
          cy={body.noseX + body.length / 2}
          rx={body.width / 2}
          ry={body.length / 2}
        />
      ) : null}
    </svg>
  );
}
