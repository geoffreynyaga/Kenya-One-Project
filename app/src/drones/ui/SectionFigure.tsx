import { toText } from "../model/fields";
import { bodyCutAt, cutRing, type BodyCut } from "../model/geometry";
import {
  heightsOf,
  sizeOf,
  type SectionSize,
  type ShapedBody,
} from "../model/sectionEdits";
import { DragPart, Grip, useHeldScale } from "./DragPart";
import { niceStep } from "../../components/chart/niceStep";

const SIZE = 460;
const MARGIN = 62;
const RING = 96;
/** How far a round corner's middle lies from the square one, over its radius. */
const CORNER = 1 - Math.SQRT1_2;

const mm = (metres: number) => Math.round(metres * 1000);

/**
 * One cross-section to scale, seen from the front, on a square grid. Its
 * edges and its corner can be dragged. Its neighbours are drawn behind it.
 */
export function SectionFigure({
  body,
  index,
  onChange,
}: {
  body: ShapedBody;
  index: number;
  onChange: (change: Partial<SectionSize>) => void;
}) {
  const [low, high] = heightsOf(body);
  const span = Math.max(body.width, high - low);
  const zoom = useHeldScale((SIZE - 2 * MARGIN) / span);
  const level = useHeldScale((low + high) / 2);
  const onHold = (held: boolean) => {
    zoom.onHold(held);
    level.onHold(held);
  };
  const across = (y: number) => SIZE / 2 + y * zoom.scale;
  const down = (z: number) => SIZE / 2 - (z - level.scale) * zoom.scale;
  const upAt = (y: number) => level.scale + (SIZE / 2 - y) / zoom.scale;

  const outline = (cut: BodyCut) =>
    `M${cutRing(cut, RING)
      .map(([y, z]) => `${across(y)} ${down(cut.centre + z)}`)
      .join("L")}Z`;
  const cuts = body.sections.map(({ at }) => bodyCutAt(body, at * body.length));
  const size = sizeOf(body, body.sections[index]);
  const { width, height, radius, centre } = size;
  const [bottom, top] = [centre - height / 2, centre + height / 2];
  const half = Math.min(width, height) / 2;

  const step = niceStep(span / 12);
  const reach = SIZE / 2 / zoom.scale;
  const lines = Array.from(
    { length: 2 * Math.ceil(reach / step) + 1 },
    (_, line) => (line - Math.ceil(reach / step)) * step
  );
  const levels = lines.map(
    (line) => Math.round(level.scale / step) * step + line
  );
  const most = 4 * mm(span);

  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="group"
      aria-label={`Cross-section ${index + 1} from the front`}
      className="mx-auto block w-full max-w-[min(430px,34vh)] select-none"
      fontSize="13"
    >
      <path
        d={
          lines.map((y) => `M${across(y)} 0V${SIZE}`).join("") +
          levels.map((z) => `M0 ${down(z)}H${SIZE}`).join("")
        }
        stroke="#dcdad4"
        strokeWidth=".8"
      />
      <path
        d={`M${across(0)} 0V${SIZE}M0 ${down(0)}H${SIZE}`}
        stroke="#5a6068"
        strokeWidth=".8"
        strokeDasharray="10 4 2 4"
      />
      <text x="6" y={down(0) - 6} fill="#5a6068">
        Wing root
      </text>
      {[index - 1, index + 1]
        .filter((at) => cuts[at])
        .map((at) => (
          <path
            key={at}
            d={outline(cuts[at])}
            fill="none"
            stroke="#5a6068"
            strokeDasharray="4 4"
          />
        ))}
      <path
        d={outline(cuts[index])}
        fill="#fff"
        fillOpacity=".7"
        stroke="#14171a"
        strokeWidth="2.5"
      />
      <DragPart
        label="Width of the cross-section"
        text={`${mm(width)} mm`}
        value={mm(width)}
        min={0}
        max={most}
        step={1}
        valueAt={({ x }) => (2000 * (x - SIZE / 2)) / zoom.scale}
        onChange={(value) => onChange({ width: value / 1000 })}
        onHold={onHold}
      >
        <Grip x={across(width / 2)} y={down(centre)} />
      </DragPart>
      {(["Top", "Bottom"] as const).map((edge) => {
        const isTop = edge === "Top";
        const value = mm(isTop ? top : bottom);
        return (
          <DragPart
            key={edge}
            label={`${edge} of the cross-section`}
            text={`${value} mm from the wing root`}
            value={value}
            min={isTop ? mm(bottom) : -most}
            max={isTop ? most : mm(top)}
            step={1}
            valueAt={({ y }) => 1000 * upAt(y)}
            onChange={(next) => {
              const [from, to] = isTop
                ? [bottom, next / 1000]
                : [next / 1000, top];
              onChange({ height: to - from, centre: (from + to) / 2 });
            }}
            onHold={onHold}
          >
            <Grip x={across(0)} y={down(isTop ? top : bottom)} />
          </DragPart>
        );
      })}
      {half > 0 ? (
        <DragPart
          label="Corner radius of the cross-section"
          text={`${mm(radius)} mm`}
          value={mm(radius)}
          min={0}
          max={mm(half)}
          step={1}
          valueAt={({ x, y }) => {
            const out = width / 2 - (x - SIZE / 2) / zoom.scale;
            return (1000 * (out + top - upAt(y))) / 2 / CORNER;
          }}
          onChange={(value) => onChange({ radius: value / 1000 })}
          onHold={onHold}
        >
          <Grip
            x={across(width / 2 - radius * CORNER)}
            y={down(top - radius * CORNER)}
          />
        </DragPart>
      ) : null}
      <g fill="#14171a" fontWeight="600">
        <text x={SIZE / 2} y={SIZE - 14} textAnchor="middle">
          {toText(width * 1000, 1)} wide × {toText(height * 1000, 1)} high ×{" "}
          {toText(radius * 1000, 1)} corner radius, mm
        </text>
      </g>
      <text x={SIZE - 6} y="18" textAnchor="end" fill="#5a6068">
        Grid {mm(step)} mm
      </text>
    </svg>
  );
}
