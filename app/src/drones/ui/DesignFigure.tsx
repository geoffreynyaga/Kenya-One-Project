import { usePlanDimensions } from "./PlanDimensions";
import {
  BODY,
  FOREPLANE,
  ROOT_CHORD,
  SPAN,
  TAILPLANE,
  TIP_CHORD,
  type Geometry,
  type Surface,
} from "../model/designFields";
import { toText } from "../model/fields";
import { bodyTopAt } from "../model/geometry";

const WIDTH = 900;
const HEIGHT = 500;
const MARGIN = { side: 112, top: 50, bottom: 24 };

const partsOf = ({ surfaces, wing }: Geometry) =>
  [...surfaces, wing].filter((part) => part !== null);

const tipOf = ({ stations }: Surface) => stations[stations.length - 1];

const riseOf = (part: Surface) =>
  tipOf(part).y * Math.tan((part.dihedralDeg * Math.PI) / 180);

const finBase = (part: Surface, { body }: Geometry) => {
  const [root] = part.stations;
  return body ? bodyTopAt(body, root.x + root.chord / 2) : 0;
};

/** Corner points of the right side, root leading edge first. */
const rightOutline = ({ stations }: Surface) => [
  ...stations.map(({ x, y }) => ({ x, y })),
  ...stations.map(({ x, y, chord }) => ({ x: x + chord, y })).reverse(),
];

/** Half-width, and the first and last drawn heights, in metres. */
function extent(shape: Geometry, view: "plan" | "front") {
  const { body } = shape;
  const parts = partsOf(shape);
  const half = Math.max(
    ...parts.filter(({ vertical }) => !vertical).map((part) => tipOf(part).y),
    (body?.width ?? 0) / 2
  );
  const downs =
    view === "plan"
      ? parts.flatMap((part) => rightOutline(part).map(({ x }) => x))
      : parts.flatMap((part) =>
          part.vertical
            ? [-(finBase(part, shape) + tipOf(part).y)]
            : [0, -riseOf(part)]
        );
  if (body)
    downs.push(
      ...(view === "plan"
        ? [body.noseX, body.noseX + body.length]
        : [-body.height / 2, body.height / 2])
    );
  return { half, first: Math.min(...downs), last: Math.max(...downs) };
}

/** A dimensioned plan or front view. `parent` is drawn behind at one scale. */
export function DesignFigure({
  geometry,
  view,
  parent,
}: {
  geometry: Geometry;
  view: "plan" | "front";
  parent?: Geometry;
}) {
  const { wing } = geometry;
  const { dimension, editor } = usePlanDimensions(geometry);
  if (!wing) return null;
  const sizes = [geometry, ...(parent?.wing ? [parent] : [])].map((shape) =>
    extent(shape, view)
  );
  const half = Math.max(...sizes.map((size) => size.half));
  const first = Math.min(...sizes.map((size) => size.first));
  const last = Math.max(...sizes.map((size) => size.last));
  const room = HEIGHT - MARGIN.top - MARGIN.bottom;
  const scale = Math.min(
    (WIDTH / 2 - MARGIN.side) / half,
    last > first ? room / (last - first) : Infinity
  );
  const centre = WIDTH / 2;
  const offset = MARGIN.top + (room - (last - first) * scale) / 2;
  const across = (y: number) => centre + y * scale;
  const down = (x: number) => offset + (x - first) * scale;

  const planOf = (part: Surface) => {
    const [root] = part.stations;
    if (part.vertical)
      return `M${centre} ${down(root.x)}V${down(root.x + root.chord)}`;
    const right = rightOutline(part);
    const left = right.map(({ x, y }) => ({ x, y: -y })).reverse();
    return `M${[...right, ...left]
      .map(({ x, y }) => `${across(y)} ${down(x)}`)
      .join("L")}Z`;
  };
  const frontOf = (part: Surface, shape: Geometry) => {
    const { y } = tipOf(part);
    if (part.vertical) {
      const base = finBase(part, shape);
      return `M${centre} ${down(-base)}V${down(-base - y)}`;
    }
    const tip = down(-riseOf(part));
    return `M${across(-y)} ${tip}L${centre} ${down(0)}L${across(y)} ${tip}`;
  };

  const drawing = (shape: Geometry, ghost: boolean) => {
    const { body } = shape;
    const line = ghost
      ? { stroke: "#a6abb1", strokeDasharray: "5 4", fill: "none" }
      : { stroke: "#14171a", fill: "#f4f3ef" };
    const thick = ghost ? 1 : 2.4;
    return (
      <g strokeWidth={ghost ? 1 : 1.4} strokeLinejoin="round">
        {partsOf(shape).map((part) =>
          view === "plan" ? (
            <path
              key={part.id}
              d={planOf(part)}
              {...line}
              strokeWidth={part.vertical ? thick : undefined}
            />
          ) : (
            <path
              key={part.id}
              d={frontOf(part, shape)}
              {...line}
              fill="none"
              strokeWidth={thick}
            />
          )
        )}
        {body ? (
          <ellipse
            cx={centre}
            cy={view === "plan" ? down(body.noseX + body.length / 2) : down(0)}
            rx={(body.width / 2) * scale}
            ry={((view === "plan" ? body.length : body.height) / 2) * scale}
            {...line}
          />
        ) : null}
      </g>
    );
  };

  const tip = tipOf(wing);
  const left = across(-tip.y);
  const right = across(tip.y);
  const plane = geometry.surfaces.find((part) => !part.vertical);
  const position = plane?.id === FOREPLANE.id ? FOREPLANE : TAILPLANE;
  const { body } = geometry;
  return (
    <>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role={view === "plan" ? "group" : "img"}
        aria-label={`${view === "plan" ? "Plan" : "Front"} view, span ${toText(
          2 * tip.y
        )} m`}
        className="mx-auto block max-h-[64vh] w-full font-mono"
        fontSize="13"
      >
        <path
          d={`M${centre} 30V${HEIGHT - 6}`}
          stroke="#c9ccd0"
          strokeDasharray="9 4 2 4"
        />
        {parent?.wing ? drawing(parent, true) : null}
        {drawing(geometry, false)}
        {view === "plan" ? (
          <>
            {dimension(SPAN, tip.y * 2, left, right, 30, true)}
            {dimension(
              ROOT_CHORD,
              wing.stations[0].chord,
              down(0),
              down(wing.stations[0].chord),
              left - 12
            )}
            {dimension(
              TIP_CHORD,
              tip.chord,
              down(tip.x),
              down(tip.x + tip.chord),
              right + 84
            )}
            {body &&
              dimension(
                BODY.length,
                body.length,
                down(body.noseX),
                down(body.noseX + body.length),
                left - 68
              )}
            {plane &&
              dimension(
                position.position,
                plane.stations[0].x * position.side,
                down(0),
                down(plane.stations[0].x),
                right + 24
              )}
          </>
        ) : (
          <>
            <path
              d={`M${left} 26H${right}M${left} 20v12M${right} 20v12`}
              stroke="#e8452b"
            />
            <text x={centre} y="16" textAnchor="middle" fill="#b7361f">
              {toText(2 * tip.y)} m
            </text>
            <text x={right + 8} y={down(-riseOf(wing)) + 4} fill="#5a6068">
              {toText(wing.dihedralDeg)}°
            </text>
          </>
        )}
      </svg>
      {view === "plan" && editor}
    </>
  );
}
