import { toText } from "../model/fields";
import type { PowerPolar } from "../model/energy";

const WIDTH = 620;
const HEIGHT = 240;
const PAD = { top: 20, right: 24, bottom: 42, left: 60 };

/** Level-flight electrical power against airspeed, with V_Pmin, V_Dmin and cruise. */
export function PowerPolarFigure({ polar }: { polar: PowerPolar }) {
  if (polar.points.length < 2) return null;

  const minX = polar.points[0].speedKmh;
  const maxX = polar.points[polar.points.length - 1].speedKmh;
  const capY = Math.max(polar.cruiseW * 2.5, polar.minPowerW * 3, 50);
  const clipped = polar.points.filter((p) => p.totalW <= capY);
  if (clipped.length < 2) return null;
  const maxY = Math.max(...clipped.map((p) => p.totalW), polar.cruiseW * 1.15);

  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const xOf = (speed: number) => PAD.left + ((speed - minX) / (maxX - minX)) * plotW;
  const yOf = (watts: number) => PAD.top + plotH - (watts / maxY) * plotH;

  const totalLine = clipped
    .map((p) => `${xOf(p.speedKmh).toFixed(1)},${yOf(p.totalW).toFixed(1)}`)
    .join(" ");

  const yTicks = [0, maxY / 3, (2 * maxY) / 3, maxY];
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minX + t * (maxX - minX));

  return (
    <figure className="m-0 max-w-[860px]">
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-4">
        <span className="text-copy font-semibold text-ink">
          Level-flight electrical power
        </span>
        <span className="text-small text-ink-muted">
          Best endurance {toText(polar.minPowerKmh, 0)} km/h · Best range{" "}
          {toText(polar.bestRangeKmh, 0)} km/h · Min drag{" "}
          {toText(polar.minDragKmh, 0)} km/h
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label="Level-flight electrical power versus airspeed"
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
                {Math.round(tick)}
              </text>
            </g>
          );
        })}

        {xTicks.map((tick) => (
          <text
            key={tick}
            x={xOf(tick)}
            y={HEIGHT - 18}
            textAnchor="middle"
            className="fill-ink-muted text-[11px]"
          >
            {Math.round(tick)}
          </text>
        ))}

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

        {polar.stallKmh >= minX && polar.stallKmh <= maxX ? (
          <g>
            <line
              x1={xOf(polar.stallKmh)}
              x2={xOf(polar.stallKmh)}
              y1={PAD.top}
              y2={HEIGHT - PAD.bottom}
              stroke="#e8452b"
              strokeDasharray="4 4"
              strokeOpacity={0.6}
            />
            <text
              x={xOf(polar.stallKmh) + 4}
              y={PAD.top + 12}
              className="fill-accent-dark text-[11px]"
            >
              Stall
            </text>
          </g>
        ) : null}

        {polar.minPowerKmh >= minX && polar.minPowerKmh <= maxX ? (
          <line
            x1={xOf(polar.minPowerKmh)}
            x2={xOf(polar.minPowerKmh)}
            y1={PAD.top}
            y2={HEIGHT - PAD.bottom}
            stroke="currentColor"
            strokeDasharray="2 4"
            strokeOpacity={0.35}
          />
        ) : null}

        <polyline
          fill="none"
          stroke="#14171a"
          strokeWidth={2}
          points={totalLine}
        />

        {polar.cruiseKmh >= minX &&
        polar.cruiseKmh <= maxX &&
        polar.cruiseW <= maxY ? (
          <g>
            <circle
              cx={xOf(polar.cruiseKmh)}
              cy={yOf(polar.cruiseW)}
              r={4.5}
              fill="#e8452b"
            />
            <text
              x={Math.min(xOf(polar.cruiseKmh) + 8, WIDTH - PAD.right - 105)}
              y={Math.max(yOf(polar.cruiseW) - 8, PAD.top + 12)}
              className="fill-ink text-[12px] font-medium"
            >
              Cruise {Math.round(polar.cruiseW)} W
            </text>
          </g>
        ) : null}

        <text
          x={PAD.left + plotW / 2}
          y={HEIGHT - 2}
          textAnchor="middle"
          className="fill-ink-muted text-[11px]"
        >
          True airspeed (km/h)
        </text>
        <text
          x={14}
          y={PAD.top + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${PAD.top + plotH / 2})`}
          className="fill-ink-muted text-[11px]"
        >
          Bus power (W)
        </text>
      </svg>
    </figure>
  );
}
