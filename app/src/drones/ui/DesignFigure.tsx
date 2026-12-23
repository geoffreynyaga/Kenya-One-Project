import { usePlanDimensions } from "./PlanDimensions";
import {
  BODY,
  FOREPLANE,
  ROOT_CHORD,
  SPAN,
  TAILPLANE,
  TIP_CHORD,
  type Body,
  type Geometry,
  type Surface,
} from "../model/designFields";
import { toText } from "../model/fields";
import { bodyCutAt, bodyCuts, bodyLoop, cutRing } from "../model/geometry";
import { seatOf } from "../model/mesh";

const WIDTH = 900;
const HEIGHT = 500;
const OUTLINE_CUTS = 48;
const MARGIN = { side: 112, top: 50, bottom: 24 };

const partsOf = ({ surfaces, wing }: Geometry) =>
  [...surfaces, wing].filter((part) => part !== null);

const tipOf = ({ stations }: Surface) => stations[stations.length - 1];

const riseOf = (part: Surface) =>
  tipOf(part).y * Math.tan((part.dihedralDeg * Math.PI) / 180);

const finBase = (part: Surface, { body }: Geometry) => seatOf(part, body).base;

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
            : part.stations.flatMap((s) => {
                const up =
                  seatOf(part, body).centre +
                  s.y * Math.tan((part.dihedralDeg * Math.PI) / 180);
                const radius = ((shape.thickness ?? 0) * s.chord) / 2;
                return [-up - radius, -up + radius];
              })
        );
  if (body)
    downs.push(
      ...(view === "plan"
        ? [body.noseX, body.noseX + body.length]
        : bodyCuts(body, OUTLINE_CUTS).flatMap((along) => {
            const { centre, height } = bodyCutAt(body, along);
            return [-centre - height / 2, -centre + height / 2];
          }))
    );
  return { half, first: Math.min(...downs), last: Math.max(...downs) };
}

/** The body from the front: each cross-section, or its widest when smooth. */
function frontLoops(body: Body): [number, number][][] {
  const cuts = body.sections?.map(({ at }) => at * body.length) ?? [
    body.length / 2,
  ];
  return cuts.map((along) => {
    const cut = bodyCutAt(body, along);
    return cutRing(cut, 96).map(([y, z]) => [-cut.centre - z, y]);
  });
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
  const { dimension, editor, gapMode } = usePlanDimensions(geometry);
  if (!wing) return null;
  const sizes = [geometry, ...(parent?.wing ? [parent] : [])].map((shape) =>
    extent(shape, view)
  );
  const half = Math.max(...sizes.map((size) => size.half));
  const first = Math.min(...sizes.map((size) => size.first));
  const last = Math.max(...sizes.map((size) => size.last));
  const room =
    HEIGHT - MARGIN.top - MARGIN.bottom - (view === "front" ? 40 : 0);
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
    if (shape.thickness) {
      const angle = Math.tan((part.dihedralDeg * Math.PI) / 180);
      const { centre: seat } = seatOf(part, shape.body);
      const sections = [
        ...part.stations
          .slice(1)
          .reverse()
          .map((s) => ({ ...s, y: -s.y })),
        ...part.stations,
      ];
      const side = (n: number) =>
        sections.map(
          (s) =>
            across(s.y) +
            "," +
            down(
              -seat -
                Math.abs(s.y) * angle +
                (n * s.chord * shape.thickness!) / 2
            )
        );
      return "M" + [...side(-1), ...side(1).reverse()].join("L") + "Z";
    }
    const tip = down(-riseOf(part));
    return `M${across(-y)} ${tip}L${centre} ${down(0)}L${across(y)} ${tip}`;
  };

  const drawing = (shape: Geometry, ghost: boolean) => {
    const { body } = shape;
    const line = ghost
      ? { stroke: "#a6abb1", strokeDasharray: "5 4", fill: "none" }
      : { stroke: "#14171a", fill: "#fdfcfa" };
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
              fill={part.vertical ? "none" : line.fill}
              strokeWidth={part.vertical ? thick : 1.2}
            />
          )
        )}
        {body ? (
          <path
            d={(view === "plan" ? [bodyLoop(body)] : frontLoops(body))
              .map(
                (loop) =>
                  `M${loop
                    .map(([along, out]) => `${across(out)} ${down(along)}`)
                    .join("L")}Z`
              )
              .join("")}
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
  const root = wing.stations[0];
  const edge = across(half);
  const reference = gapMode ? root.chord : 0;
  const tailRoot = plane?.stations[0];
  const overlap =
    tailRoot &&
    position === TAILPLANE &&
    tailRoot.x < root.chord &&
    tailRoot.x + tailRoot.chord > 0;
  return (
    <>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="group"
        aria-label={`${view === "plan" ? "Plan" : "Front"} view, span ${toText(
          2 * tip.y
        )} m`}
        className="mx-auto block max-h-[72vh] w-full"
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
            {overlap && (
              <path
                d={planOf(plane)}
                fill="none"
                stroke="#777e86"
                strokeDasharray="5 4"
                pointerEvents="none"
              />
            )}
            {dimension(
              SPAN,
              tip.y * 2,
              left,
              right,
              30,
              down(tip.x),
              scale,
              true
            )}
            {dimension(
              ROOT_CHORD,
              wing.stations[0].chord,
              down(0),
              down(wing.stations[0].chord),
              WIDTH - edge - 24,
              centre,
              scale
            )}
            {dimension(
              TIP_CHORD,
              tip.chord,
              down(tip.x),
              down(tip.x + tip.chord),
              edge + 34,
              right,
              scale
            )}
            {body &&
              dimension(
                BODY.length,
                body.length,
                down(body.noseX),
                down(body.noseX + body.length),
                WIDTH - edge - 78,
                centre,
                scale
              )}
            {plane &&
              dimension(
                position.position,
                (plane.stations[0].x - reference) * position.side,
                down(reference),
                down(plane.stations[0].x),
                edge + 94,
                centre,
                scale * position.side
              )}
          </>
        ) : (
          <>
            {body && (
              <>
                {dimension(
                  BODY.width,
                  body.width,
                  across(-body.width / 2),
                  across(body.width / 2),
                  HEIGHT - 10,
                  down(0),
                  scale,
                  true
                )}
                {dimension(
                  BODY.height,
                  body.height,
                  down(-body.height / 2),
                  down(body.height / 2),
                  left - 46,
                  centre,
                  scale
                )}
              </>
            )}
            <path
              d={`M${left} 26H${right}M${left} 20v12M${right} 20v12`}
              stroke="#14171a"
            />
            <text x={centre} y="16" textAnchor="middle" fill="#14171a">
              {toText(2 * tip.y)} m
            </text>
            <text x={right + 8} y={down(-riseOf(wing)) + 4} fill="#5a6068">
              {toText(wing.dihedralDeg)}°
            </text>
          </>
        )}
      </svg>
      {editor}
      {view === "plan" && overlap && (
        <p className="mt-2 text-center text-copy text-accent-dark">
          The tailplane overlaps the wing at the centreline. Set a positive
          clear gap to move it behind the wing.
        </p>
      )}
    </>
  );
}
