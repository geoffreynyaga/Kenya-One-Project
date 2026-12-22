import { toText } from "../model/fields";

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
const BOX = { width: 260, height: 150 };

/** The payload box in isometric view, with its three sides in proportion. */
export function EnvelopeFigure({
  sidesMm: [length, width, height],
}: {
  sidesMm: [number, number, number];
}) {
  const scale = Math.min(
    BOX.width / ((length + width) * COS),
    BOX.height / ((length + width) * SIN + height)
  );
  const at = (along: number, across: number, up: number) => ({
    x: 300 + (along - across) * COS * scale,
    y: 190 - ((along + across) * SIN + up) * scale,
  });
  const line = (...points: { x: number; y: number }[]) =>
    `M${points.map(({ x, y }) => `${x} ${y}`).join("L")}`;

  const near = at(0, 0, 0);
  const nearTop = at(0, 0, height);
  const right = at(length, 0, 0);
  const rightTop = at(length, 0, height);
  const left = at(0, width, 0);
  const leftTop = at(0, width, height);
  return (
    <svg
      viewBox="20 20 600 200"
      role="img"
      aria-label={`Payload box ${length} by ${width} by ${height} mm`}
      className="mx-auto block w-full max-w-[900px] font-mono"
      fill="none"
      fontSize="12"
    >
      <path
        d={`${line(left, near, right, rightTop, nearTop, leftTop)}Z${line(
          near,
          nearTop
        )}${line(leftTop, at(length, width, height), rightTop)}`}
        stroke="#14171a"
        strokeLinejoin="round"
      />
      <g fill="#5a6068">
        <text x={(near.x + right.x) / 2 + 10} y={(near.y + right.y) / 2 + 16}>
          Length {toText(length)}
        </text>
        <text
          x={(near.x + left.x) / 2 - 10}
          y={(near.y + left.y) / 2 + 16}
          textAnchor="end"
        >
          Width {toText(width)}
        </text>
        <text x={right.x + 12} y={(right.y + rightTop.y) / 2 + 4}>
          Height {toText(height)} mm
        </text>
      </g>
    </svg>
  );
}
