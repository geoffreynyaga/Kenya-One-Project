import {
  LineChart,
  niceDomain,
  type Point,
} from "../../components/chart/LineChart";
import type { PowerPolar } from "../model/energy";
import { toText } from "../model/fields";

/** Power in level flight against airspeed, with the cruise point. */
export function PowerPolarFigure({ polar }: { polar: PowerPolar }) {
  const cap = Math.max(polar.cruiseW * 2.5, polar.minPowerW * 3, 50);
  const points = polar.points
    .filter(({ totalW }) => totalW <= cap)
    .map(({ speedKmh, totalW }): Point => [speedKmh, totalW]);
  if (points.length < 2) return null;
  const name = polar.source === "shaft" ? "Shaft power" : "Electrical power";
  const watts = `${Math.round(polar.cruiseW)} W`;

  return (
    <figure className="m-0">
      <figcaption>
        <h2 className="m-0 text-lead font-semibold text-ink">
          Cruise needs {watts}
        </h2>
        <p className="m-0 mt-1">
          Longest endurance is at {toText(polar.minPowerKmh, 0)} km/h, longest
          range at {toText(polar.bestRangeKmh, 0)} km/h and least drag at{" "}
          {toText(polar.minDragKmh, 0)} km/h.
        </p>
      </figcaption>
      <LineChart
        label={`${name} in level flight against airspeed. Cruise at ${toText(polar.cruiseKmh, 0)} kilometres per hour needs ${Math.round(polar.cruiseW)} watts.`}
        x={[
          Math.min(points[0][0], polar.stallKmh * 0.95),
          polar.points[polar.points.length - 1].speedKmh,
        ]}
        y={niceDomain(0, Math.max(...points.map(([, y]) => y)), 5)}
        xLabel="True airspeed, km/h"
        yLabel={`${name}, W`}
        series={[{ label: "Total", points, main: true }]}
        limit={{ x: polar.stallKmh, label: "Stall", below: true }}
        point={{
          at: [polar.cruiseKmh, polar.cruiseW],
          label: `Cruise, ${watts}`,
        }}
      />
    </figure>
  );
}
