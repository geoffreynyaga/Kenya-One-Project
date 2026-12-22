import { durationLabel } from "../model/timeFields";

const CENTRE = { x: 320, y: 190 };
const RADIUS = 140;

/** The first whole-hour dial the time fits on, doubling from one hour. */
const dialHours = (minutes: number) =>
  2 ** Math.max(0, Math.ceil(Math.log2(minutes / 60)));

const point = (share: number, radius: number) => {
  const angle = share * 2 * Math.PI - Math.PI / 2;
  return `${CENTRE.x + radius * Math.cos(angle)} ${
    CENTRE.y + radius * Math.sin(angle)
  }`;
};

/** A dial sized to the entered time. `caption` says what the time limits. */
export function ClockFigure({
  minutes,
  caption,
}: {
  minutes: number;
  caption: string;
}) {
  const hours = dialHours(minutes);
  const share = minutes / (hours * 60);
  return (
    <svg
      viewBox="140 20 360 345"
      role="img"
      aria-label={`${durationLabel(minutes)}, ${caption}`}
      className="mx-auto block max-h-[60vh] w-full max-w-[640px] font-mono"
      fill="none"
    >
      <circle
        cx={CENTRE.x}
        cy={CENTRE.y}
        r={RADIUS}
        stroke="#c9ccd0"
        strokeWidth="10"
      />
      <circle
        cx={CENTRE.x}
        cy={CENTRE.y}
        r={RADIUS}
        stroke="#e8452b"
        strokeWidth="10"
        pathLength="1"
        strokeDasharray={`${share} 1`}
        transform={`rotate(-90 ${CENTRE.x} ${CENTRE.y})`}
      />
      {[0, 0.25, 0.5, 0.75].map((mark) => (
        <path
          key={mark}
          d={`M${point(mark, RADIUS - 14)}L${point(mark, RADIUS - 24)}`}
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
    </svg>
  );
}
