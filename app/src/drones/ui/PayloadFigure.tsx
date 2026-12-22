import { toText } from "../model/fields";
import type { PayloadPlan } from "../model/payloadFields";
import { DragPart, Grip, useHeldScale } from "./DragPart";

const BASE = 190;
const TOP = 60;
const LEFT = 40;
const RIGHT = 600;

/**
 * Payload carried through the flight, with mass to scale and time not. The
 * launch load can be dragged up or down.
 */
export function PayloadFigure({
  plan,
  onLaunchMass,
}: {
  plan: PayloadPlan;
  onLaunchMass: (kg: number) => void;
}) {
  const masses = plan.phases.map(({ massKg }) => massKg);
  const { scale, onHold } = useHeldScale(
    1.25 * Math.max(...masses.map((mass) => mass ?? 0)) || 1
  );
  const launchKg = masses[0];
  const width = (RIGHT - LEFT) / masses.length;
  return (
    <svg
      viewBox="20 20 600 210"
      role="group"
      aria-label="Payload carried in each flight phase"
      className="mx-auto block w-full max-w-[900px] font-mono"
      fill="none"
      fontSize="12"
    >
      <path d={`M${LEFT} ${BASE}H${RIGHT}`} stroke="#14171a" />
      {plan.phases.map(({ id, label, massKg }, index) => {
        const x = LEFT + index * width;
        const middle = x + width / 2;
        const y = BASE - ((massKg ?? 0) / scale) * (BASE - TOP);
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
      {launchKg === null ? null : (
        <DragPart
          label="Payload at launch on the drawing"
          text={`${toText(launchKg)} kg`}
          value={launchKg}
          min={0}
          max={scale}
          valueAt={({ y }) => ((BASE - y) / (BASE - TOP)) * scale}
          onChange={onLaunchMass}
          onHold={onHold}
        >
          <Grip
            x={LEFT + width / 8}
            y={BASE - (launchKg / scale) * (BASE - TOP)}
          />
        </DragPart>
      )}
    </svg>
  );
}
