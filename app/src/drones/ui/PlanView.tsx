import type { Geometry } from "../model/designFields";
import { BOOM_MM, type Part } from "../model/equipment";
import { bodyLoop } from "../model/geometry";

const PADDING = 1.06;
/** Height of the drawing over its width. */
const PROPORTION = 0.75;

const propRadius = ({ propDiameterMm }: Part) => (propDiameterMm ?? 0) / 2000;

/** Front and back of the drawing in metres, propellers included. */
function lengthwise({ wing, surfaces, body }: Geometry, drives: Part[]) {
  const parts = [wing, ...surfaces].filter((part) => part !== null);
  const xs = parts.flatMap(({ stations }) =>
    stations.flatMap(({ x, chord }) => [x, x + chord])
  );
  if (body) xs.push(body.noseX, body.noseX + body.length);
  drives.forEach((part) => {
    const reach =
      part.kind === "lift" ? propRadius(part) : (part.sizeMm?.[0] ?? 0) / 2000;
    xs.push(part.point[0] - reach, part.point[0] + reach);
  });
  return [Math.min(...xs), Math.max(...xs)];
}

/** Half of the drawing width, in metres, that the aircraft fits inside. */
export function planReach(geometry: Geometry, drives: Part[] = []): number {
  const { wing, surfaces } = geometry;
  const [front, back] = lengthwise(geometry, drives);
  const ys = [wing, ...surfaces]
    .filter((part) => part !== null)
    .filter(({ vertical }) => !vertical)
    .flatMap(({ stations }) => stations.map(({ y }) => y));
  drives.forEach((part) => ys.push(Math.abs(part.point[1]) + propRadius(part)));
  return (
    Math.max(
      ...ys,
      (back - front) / 2 / PROPORTION,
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
  drives = [],
  reach,
  label,
}: {
  geometry: Geometry;
  /** Motors with their propellers, drawn where they are placed. */
  drives?: Part[];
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
  const [front, back] = lengthwise(geometry, drives);
  const middle = (front + back) / 2;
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
      <Booms lifts={drives.filter(({ kind }) => kind === "lift")} />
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
        <path
          vectorEffect="non-scaling-stroke"
          d={`M${bodyLoop(body)
            .map(([x, y]) => `${y} ${x}`)
            .join("L")}Z`}
        />
      ) : null}
      {drives.map((part) => (
        <Drive key={part.id} part={part} />
      ))}
    </svg>
  );
}

/** A tube from the front to the rear lift motor on each side. */
function Booms({ lifts }: { lifts: Part[] }) {
  return [-1, 1].map((side) => {
    const pair = lifts.filter(({ point }) => Math.sign(point[1]) === side);
    if (pair.length < 2) return null;
    const xs = pair.map(({ point }) => point[0]);
    const width = BOOM_MM / 1000;
    return (
      <rect
        key={side}
        vectorEffect="non-scaling-stroke"
        x={pair[0].point[1] - width / 2}
        y={Math.min(...xs)}
        width={width}
        height={Math.max(...xs) - Math.min(...xs)}
      />
    );
  });
}

/** A motor from above. A cruise propeller is seen edge on, a lift one as a disc. */
function Drive({ part }: { part: Part }) {
  const [x, y] = part.point;
  const [length, width] = (part.sizeMm ?? [0, 0]).map((mm) => mm / 1000);
  const radius = propRadius(part);
  if (part.kind === "lift")
    return (
      <g data-drive={part.id}>
        <circle
          vectorEffect="non-scaling-stroke"
          cx={y}
          cy={x}
          r={radius}
          fill="none"
        />
        <circle cx={y} cy={x} r={width / 2} fill="#14171a" stroke="none" />
      </g>
    );
  const front = x - length / 2;
  return (
    <g data-drive={part.id}>
      <rect
        x={y - width / 2}
        y={front}
        width={width}
        height={length}
        fill="#14171a"
        stroke="none"
      />
      <path
        vectorEffect="non-scaling-stroke"
        d={`M${y - radius} ${front}H${y + radius}`}
      />
    </g>
  );
}
