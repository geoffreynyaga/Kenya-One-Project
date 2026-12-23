import { useState } from "react";
import { calculateMtowSizing } from "../compute/mtowSizing";

const ranges = [400, 800, 1200, 1600, 2000];

export default function RangeStudy() {
  const [passengers, setPassengers] = useState(3);
  const estimates = ranges.map(
    (range) =>
      calculateMtowSizing({
        aircraft_type: "GA_Single",
        crew: 1,
        pax: passengers,
        range,
        altitude: 10000,
        propellerEfficiency: 0.78,
        aspectRatio: 7.8,
        xAxisLimits: [1000, 4000],
        yAxisLimits: [1000, 4000],
      }).finalMTOW
  );

  return (
    <figure className="m-0 break-inside-avoid border border-rule bg-field">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule-soft bg-paper px-4 py-2 font-mono text-micro tracking-tab text-ink-label">
        <span>01 · LIVE MTOW SIZING</span>
        <span className="text-ink-faint">GA SINGLE · 1 PILOT</span>
      </div>
      <div className="p-4 sm:p-5">
        <figcaption className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[15px] font-medium text-ink">
            Takeoff weight vs. range
          </span>
          <label className="flex items-center gap-2 font-mono text-micro tracking-tab text-ink-muted">
            PASSENGERS
            <select
              aria-label="Passengers"
              className="border border-rule bg-paper px-2.5 py-1 font-mono text-value text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              value={passengers}
              onChange={(e) => setPassengers(Number(e.target.value))}
            >
              {[1, 2, 3].map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
          </label>
        </figcaption>
        <ul
          aria-live="polite"
          className="mb-1 mt-5 grid list-none gap-3 p-0 font-mono text-[12px] sm:text-value"
        >
          {ranges.map((range, i) => {
            const weight = estimates[i];
            return (
              <li
                key={range}
                className="grid grid-cols-[7.5ch_1fr_8.5ch] items-center gap-2.5 whitespace-nowrap sm:grid-cols-[9ch_1fr_9ch]"
              >
                <span className="text-ink-muted">
                  {range.toLocaleString("en-US")} km
                </span>
                <div className="h-3 bg-panel">
                  <div
                    className="h-full bg-accent transition-[width] duration-150"
                    style={{ width: `${(100 * (weight ?? 0)) / 3500}%` }}
                  />
                </div>
                <span className="text-right font-medium text-ink">
                  {weight
                    ? Math.round(weight).toLocaleString("en-US") + " lb"
                    : "—"}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </figure>
  );
}
