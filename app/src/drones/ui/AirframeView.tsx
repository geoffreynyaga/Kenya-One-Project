import { useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";

import type { Geometry } from "../model/designFields";
import {
  dot,
  meshOf,
  normalOf,
  outlinesOf,
  type Point,
} from "../model/mesh";

const WIDTH = 760;
const HEIGHT = 400;
const MARGIN = 30;
/** Nose to the lower left, seen from above and in front. */
const START = { yaw: 38, pitch: 28 };
const RADIANS = Math.PI / 180;
/** Distance to the viewer, in radii of the aircraft. */
const VIEWER = 6;
const LIGHT: Point = [-0.35, -0.3, 0.89];
const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-10, 0],
  ArrowRight: [10, 0],
  ArrowUp: [0, 10],
  ArrowDown: [0, -10],
};

const shade = (face: Point[]) => {
  const normal = normalOf(face);
  const facing = dot(normal, LIGHT) / (Math.hypot(...normal) || 1);
  const grey = Math.round(48 + 17 * (facing + 1));
  return `hsl(44 12% ${grey}%)`;
};

/** The aircraft as a solid that can be turned by dragging or arrow keys. */
export function AirframeView({
  geometry,
  thickness,
  parent,
  start = START,
}: {
  geometry: Geometry;
  /** Section thickness as a share of the chord. */
  thickness: number;
  parent?: Geometry;
  /** Angles to begin at, in degrees. */
  start?: typeof START;
}) {
  const [angle, setAngle] = useState(start);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const faces = useMemo(
    () =>
      meshOf(geometry, thickness).map((points, id) => ({
        id,
        points,
        fill: shade(points),
      })),
    [geometry, thickness]
  );
  const ghost = parent?.wing ? outlinesOf(parent) : [];

  const all = [...faces.flatMap(({ points }) => points), ...ghost.flat()];
  const bound = (axis: number, pick: "min" | "max") =>
    all.reduce(
      (best, point) => Math[pick](best, point[axis]),
      pick === "min" ? Infinity : -Infinity
    );
  const centre = [0, 1, 2].map(
    (axis) => (bound(axis, "min") + bound(axis, "max")) / 2
  );
  const radius = Math.max(
    ...all.map(([x, y]) => Math.hypot(x - centre[0], y - centre[1]))
  );
  const halfHeight = bound(2, "max") - centre[2];

  const sinYaw = Math.sin(angle.yaw * RADIANS);
  const cosYaw = Math.cos(angle.yaw * RADIANS);
  const sinPitch = Math.sin(angle.pitch * RADIANS);
  const cosPitch = Math.cos(angle.pitch * RADIANS);
  // Depends on pitch alone, so turning the aircraft never changes its size.
  const near = VIEWER / (VIEWER - 1);
  const tall = radius * Math.abs(sinPitch) + halfHeight * cosPitch;
  const scale = Math.min(
    (WIDTH / 2 - MARGIN) / (radius * near),
    (HEIGHT / 2 - MARGIN) / (tall * near)
  );

  const project = ([x, y, z]: Point) => {
    const [dx, dy, dz] = [x - centre[0], y - centre[1], z - centre[2]];
    const away = dx * cosYaw - dy * sinYaw;
    const across = -(dx * sinYaw + dy * cosYaw);
    const depth = dz * sinPitch - away * cosPitch;
    const size = (scale * VIEWER) / (VIEWER - depth / radius);
    return {
      x: WIDTH / 2 + across * size,
      y: HEIGHT / 2 - (away * sinPitch + dz * cosPitch) * size,
      depth,
    };
  };
  const path = (points: { x: number; y: number }[]) =>
    `M${points.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;

  const drawn = faces
    .map(({ id, points, fill }) => {
      const corners = points.map(project);
      const turn = corners.reduce((sum, { x, y }, index) => {
        const next = corners[(index + 1) % corners.length];
        return sum + x * next.y - next.x * y;
      }, 0);
      return {
        id,
        fill,
        d: path(corners),
        // Screen y runs down, so a face towards the viewer turns negative.
        visible: turn < 0,
        depth: corners.reduce((sum, { depth }) => sum + depth, 0) / corners.length,
      };
    })
    .filter(({ visible }) => visible)
    .sort((a, b) => a.depth - b.depth);

  const turnBy = (yaw: number, pitch: number) =>
    setAngle((current) => ({
      yaw: current.yaw + yaw,
      pitch: Math.max(-90, Math.min(90, current.pitch + pitch)),
    }));
  const onPointerMove = (event: PointerEvent) => {
    if (!drag.current) return;
    turnBy(
      (event.clientX - drag.current.x) * 0.5,
      (event.clientY - drag.current.y) * 0.5
    );
    drag.current = { x: event.clientX, y: event.clientY };
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const turn = KEYS[event.key];
    if (!turn) return;
    event.preventDefault();
    turnBy(...turn);
  };
  const release = () => {
    drag.current = null;
  };

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="3D view. Drag or use the arrow keys to turn the aircraft."
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        className="block w-full cursor-grab touch-pan-y focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink active:cursor-grabbing"
      >
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          aria-hidden="true"
          className="mx-auto block max-h-[64vh] w-full"
          strokeLinejoin="round"
        >
          {drawn.map(({ id, d, fill }) => (
            <path
              key={id}
              d={d}
              fill={fill}
              stroke="#14171a"
              strokeOpacity=".28"
              strokeWidth=".7"
            />
          ))}
          {ghost.map((points) => path(points.map(project))).map((d) => (
            <path
              key={d}
              d={d}
              fill="none"
              stroke="#5a6068"
              strokeDasharray="5 4"
            />
          ))}
        </svg>
      </button>
      <button
        type="button"
        onClick={() => setAngle(start)}
        className="absolute bottom-0 right-0 text-small text-ink-muted hover:text-ink hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Reset view
      </button>
    </div>
  );
}
