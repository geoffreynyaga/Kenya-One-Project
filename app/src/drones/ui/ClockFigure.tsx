import { durationLabel } from "../model/timeFields";
import { DragPart, Grip, useHeldScale } from "./DragPart";
import { niceStep } from "../../components/chart/niceStep";

const CENTRE = { x: 320, y: 190 };
const RADIUS = 140;

/** The first dial with room beyond the time, doubling from one hour. */
const dialHours = (minutes: number) =>
  2 ** Math.max(0, Math.floor(Math.log2(minutes / 60)) + 1);

const point = (share: number, radius: number) => {
  const angle = share * 2 * Math.PI - Math.PI / 2;
  return {
    x: CENTRE.x + radius * Math.cos(angle),
    y: CENTRE.y + radius * Math.sin(angle),
  };
};

const tick = (share: number) => {
  const outer = point(share, RADIUS - 14);
  const inner = point(share, RADIUS - 24);
  return `M${outer.x} ${outer.y}L${inner.x} ${inner.y}`;
};

/**
 * A dial sized to the time, with its end to drag round. `caption` says what the
 * time limits.
 */
export function ClockFigure({
  minutes,
  caption,
  onMinutes,
}: {
  minutes: number;
  caption: string;
  onMinutes: (minutes: number) => void;
}) {
  const { scale: hours, onHold } = useHeldScale(dialHours(minutes));
  const share = minutes / (hours * 60);
  const shareAt = ({ x, y }: { x: number; y: number }) => {
    const turn = Math.atan2(x - CENTRE.x, CENTRE.y - y) / (2 * Math.PI);
    const next = (turn + 1) % 1;
    // A jump of over half the dial means the pointer crossed the top.
    if (Math.abs(next - share) > 0.5) return share > 0.5 ? 1 : 0;
    return next;
  };
  return (
    <svg
      viewBox="140 20 360 345"
      role="group"
      aria-label={`${durationLabel(minutes)}, ${caption}`}
      className="mx-auto block max-h-[60vh] w-full max-w-[640px]"
      fill="none"
    >
      <circle
        cx={CENTRE.x}
        cy={CENTRE.y}
        r={RADIUS}
        stroke="#dcdad4"
        strokeWidth="10"
      />
      <circle
        cx={CENTRE.x}
        cy={CENTRE.y}
        r={RADIUS}
        stroke="#14171a"
        strokeWidth="10"
        pathLength="1"
        strokeDasharray={`${share} 1`}
        transform={`rotate(-90 ${CENTRE.x} ${CENTRE.y})`}
      />
      {[0, 0.25, 0.5, 0.75].map((mark) => (
        <path
          key={mark}
          d={tick(mark)}
          stroke="#14171a"
        />
      ))}
      <text
        x={CENTRE.x}
        y={CENTRE.y + 4}
        textAnchor="middle"
        fontSize="28"
        fill="#14171a"
      >
        {durationLabel(minutes)}
      </text>
      <text
        x={CENTRE.x}
        y={CENTRE.y + 30}
        textAnchor="middle"
        fontSize="12"
        fill="#5a6068"
      >
        {caption}
      </text>
      <text
        x={CENTRE.x}
        y={CENTRE.y + RADIUS + 28}
        textAnchor="middle"
        fontSize="10.5"
        fill="#5a6068"
      >
        Full circle {hours} h
      </text>
      <DragPart
        label="Required time on the dial"
        text={durationLabel(minutes)}
        value={minutes}
        max={hours * 60}
        step={niceStep(hours)}
        valueAt={(at) => shareAt(at) * hours * 60}
        onChange={onMinutes}
        onHold={onHold}
      >
        <Grip {...point(share, RADIUS)} />
      </DragPart>
    </svg>
  );
}
