import { useState } from "react";
import { type SectionPoint } from "../../api/neuralfoil";

const curves = {
  cl: "Lift",
  cd: "Drag",
  cm: "Moment",
  confidence: "Confidence",
} as const;

/** Small enough for the drone rail. The slider selects an actual sample, without interpolation. */
export function SectionCurve({
  points,
  index,
  onChange,
}: {
  points: SectionPoint[];
  index: number;
  onChange: (index: number) => void;
}) {
  const [metric, setMetric] = useState<keyof typeof curves>("cl");
  const values = points.map((point) => point[metric]);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const x = (i: number) => 6 + (248 * i) / (points.length - 1);
  const y = (v: number) =>
    high === low ? 52 : 96 - (88 * (v - low)) / (high - low);
  const angle = (i: number) => Number(points[i].alphaDeg.toPrecision(6)) + "°";
  const format = (v: number) => Number(v.toPrecision(4));
  return (
    <figure className="mx-auto my-3 max-w-[420px]">
      <div
        role="group"
        aria-label="Chart quantity"
        className="flex flex-wrap gap-1 rounded-md bg-studio-fill p-1"
      >
        {(Object.keys(curves) as (keyof typeof curves)[]).map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={key === metric}
            className="min-h-8 grow rounded-md px-1 font-medium aria-pressed:bg-white aria-pressed:shadow-sm focus-visible:outline-2"
            onClick={() => setMetric(key)}
          >
            {curves[key]}
          </button>
        ))}
      </div>
      <div className="mt-2 text-ink-muted">{format(high)}</div>
      <svg
        viewBox="0 0 260 104"
        role="img"
        className="block w-full text-ink"
        aria-label={`${curves[metric]} ranges from ${format(low)} to ${format(high)} over the selected angles.`}
      >
        <path
          d="M6 8H254M6 52H254M6 96H254"
          stroke="currentColor"
          strokeOpacity=".13"
        />
        <path
          d={values
            .map((value, i) => `${i ? "L" : "M"}${x(i)} ${y(value)}`)
            .join(" ")}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
        />
        <circle
          cx={x(index)}
          cy={y(values[index])}
          r={5}
          fill="currentColor"
          stroke="white"
          strokeWidth={2}
        />
      </svg>
      <div className="text-ink-muted">{format(low)}</div>
      <figcaption>
        <label className="block text-center">
          Angle of attack {angle(index)}
          <input
            type="range"
            min={0}
            max={points.length - 1}
            value={index}
            aria-label="Inspect angle of attack"
            aria-valuetext={angle(index)}
            className="block min-h-8 w-full accent-ink focus-visible:outline-2"
            onChange={(e) => onChange(Number(e.target.value))}
          />
        </label>
        <div className="flex justify-between text-ink-muted">
          <span>{angle(0)}</span>
          <span>{angle(points.length - 1)}</span>
        </div>
      </figcaption>
    </figure>
  );
}
