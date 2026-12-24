import { toText } from "../model/fields";
import type { FirstEstimate } from "../model/sizing";

const WIDTH = 620;
const HEIGHT = 250;
const PAD = { top: 20, right: 24, bottom: 42, left: 60 };

/**
 * Gundlach Fig. 3.6: solved take-off mass against energy mass fraction,
 * clipped at 3x solved mass so the asymptote does not flatten the curve.
 */
export function SizingSweepFigure({ result }: { result: FirstEstimate }) {
  const cap = result.loadedKg * 3;
  const points = result.sweep.filter((point) => point.takeoffKg <= cap);
  if (points.length < 2) return null;

  const asymptote =
    1 -
    (result.sweep.length
      ? 1 -
        result.sweep[result.sweep.length - 1].energyFraction / 0.97
      : 0);
  const maxX = Math.max(asymptote * 1.04, result.energyFraction * 1.15, 0.1);
  const maxY = Math.max(...points.map((p) => p.takeoffKg), result.loadedKg * 1.2);
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;

  const xOf = (fraction: number) => PAD.left + (fraction / maxX) * plotW;
  const yOf = (kg: number) => PAD.top + plotH - (kg / maxY) * plotH;

  const polyline = points
    .map((point) => `${xOf(point.energyFraction).toFixed(1)},${yOf(point.takeoffKg).toFixed(1)}`)
    .join(" ");

  const dx = xOf(result.energyFraction);
  const dy = yOf(result.loadedKg);
  const asymX = xOf(asymptote);

  const yTicks = [0, maxY / 3, (2 * maxY) / 3, maxY];
  const xTicks = [0, maxX / 4, maxX / 2, (3 * maxX) / 4, maxX];

  return (
    <figure className="m-0 max-w-[860px]">
      <figcaption className="mb-2 text-copy font-semibold text-ink">
        Take-off mass against {result.energyLabel.toLowerCase()} share
      </figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Take-off mass versus ${result.energyLabel.toLowerCase()} mass fraction`}
        className="block w-full"
      >
        {yTicks.map((tick) => {
          const y = yOf(tick);
          return (
            <g key={tick}>
              <line
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity={0.1}
              />
              <text
                x={PAD.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-ink-muted text-[11px]"
              >
                {toText(tick, tick < 10 ? 1 : 0)}
              </text>
            </g>
          );
        })}

        {xTicks.map((tick) => {
          const x = xOf(tick);
          return (
            <text
              key={tick}
              x={x}
              y={HEIGHT - 18}
              textAnchor="middle"
              className="fill-ink-muted text-[11px]"
            >
              {Math.round(tick * 100)}%
            </text>
          );
        })}

        <line
          x1={PAD.left}
          x2={WIDTH - PAD.right}
          y1={HEIGHT - PAD.bottom}
          y2={HEIGHT - PAD.bottom}
          stroke="currentColor"
          strokeOpacity={0.25}
        />
        <line
          x1={PAD.left}
          x2={PAD.left}
          y1={PAD.top}
          y2={HEIGHT - PAD.bottom}
          stroke="currentColor"
          strokeOpacity={0.25}
        />

        {asymX <= WIDTH - PAD.right ? (
          <line
            x1={asymX}
            x2={asymX}
            y1={PAD.top}
            y2={HEIGHT - PAD.bottom}
            stroke="currentColor"
            strokeDasharray="4 4"
            strokeOpacity={0.35}
          />
        ) : null}

        <polyline
          fill="none"
          stroke="#14171a"
          strokeWidth={2}
          points={polyline}
        />

        <line
          x1={PAD.left}
          x2={dx}
          y1={dy}
          y2={dy}
          stroke="#e8452b"
          strokeDasharray="3 3"
          strokeOpacity={0.6}
        />
        <line
          x1={dx}
          x2={dx}
          y1={dy}
          y2={HEIGHT - PAD.bottom}
          stroke="#e8452b"
          strokeDasharray="3 3"
          strokeOpacity={0.6}
        />
        <circle cx={dx} cy={dy} r={4.5} fill="#e8452b" />
        <text
          x={Math.min(dx + 8, WIDTH - PAD.right - 90)}
          y={Math.max(dy - 8, PAD.top + 12)}
          className="fill-ink text-[12px] font-medium"
        >
          {toText(result.loadedKg, 2)} kg ({Math.round(result.energyFraction * 100)}%)
        </text>

        <text
          x={PAD.left + plotW / 2}
          y={HEIGHT - 2}
          textAnchor="middle"
          className="fill-ink-muted text-[11px]"
        >
          {result.energyLabel} mass share (% of take-off mass)
        </text>
        <text
          x={14}
          y={PAD.top + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${PAD.top + plotH / 2})`}
          className="fill-ink-muted text-[11px]"
        >
          Take-off mass (kg)
        </text>
      </svg>
    </figure>
  );
}
