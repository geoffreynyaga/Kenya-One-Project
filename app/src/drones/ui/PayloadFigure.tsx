import { toText } from "../model/fields";
import type { PayloadPlan } from "../model/payloadFields";

const BASE = 190;
const TOP = 60;
const LEFT = 40;
const RIGHT = 600;

/** Payload carried through the flight, with mass to scale and time not. */
export function PayloadFigure({ plan }: { plan: PayloadPlan }) {
  const masses = plan.phases.map(({ massKg }) => massKg);
  const heaviest = Math.max(...masses.map((mass) => mass ?? 0)) || 1;
  const width = (RIGHT - LEFT) / masses.length;
  return (
    <svg
      viewBox="20 20 600 210"
      role="img"
      aria-label="Payload carried in each flight phase"
      className="mx-auto block w-full max-w-[900px] font-mono"
      fill="none"
      fontSize="12"
    >
      <path d={`M${LEFT} ${BASE}H${RIGHT}`} stroke="#14171a" />
      {plan.phases.map(({ id, label, massKg }, index) => {
        const x = LEFT + index * width;
        const middle = x + width / 2;
        const y = BASE - ((massKg ?? 0) / heaviest) * (BASE - TOP);
        return (
          <g key={id}>
            {massKg ? (
              <>
                <rect
                  x={x}
                  y={y}
                  width={width}
                  height={BASE - y}
                  fill="#fbeae5"
                />
                <path
                  d={`M${x} ${y}H${x + width}`}
                  stroke="#e8452b"
                  strokeWidth="2"
                />
              </>
            ) : null}
            <text
              x={middle}
              y={massKg === null ? BASE - 10 : y - 10}
              textAnchor="middle"
              fontSize={massKg === null ? 12 : 16}
              fill={massKg === null ? "#b7361f" : "#14171a"}
            >
              {massKg === null ? "Not set" : `${toText(massKg)} kg`}
            </text>
            <text x={middle} y={BASE + 20} textAnchor="middle" fill="#5a6068">
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
