import {
  LineChart,
  niceDomain,
  type Point,
} from "../../components/chart/LineChart";
import { toText } from "../model/fields";
import type { FirstEstimate } from "../model/sizing";

/** The solver's sweep stops at this share of the point where mass runs away. */
const SWEEP_SHARE = 0.97;

/** Gundlach Fig. 3.6: solved takeoff mass against the share that is energy. */
export function SizingSweepFigure({ result }: { result: FirstEstimate }) {
  const cap = result.loadedKg * 3;
  const points = result.sweep
    .filter(({ takeoffKg }) => takeoffKg <= cap)
    .map((at): Point => [at.energyFraction * 100, at.takeoffKg]);
  if (points.length < 2) return null;

  const last = result.sweep[result.sweep.length - 1];
  const runaway = (last.energyFraction / SWEEP_SHARE) * 100;
  const share = result.energyFraction * 100;
  const energy = result.energyLabel.toLowerCase();
  const mass = `${toText(result.loadedKg, 2)} kg`;

  return (
    <figure className="m-0">
      <figcaption>
        <h2 className="m-0 text-lead font-semibold text-ink">
          The {energy} is {Math.round(share)}% of takeoff mass
        </h2>
        <p className="m-0 mt-1">
          At {Math.round(runaway)}% no mass is left to carry it, so no aircraft
          closes.
        </p>
      </figcaption>
      <LineChart
        label={`Takeoff mass against the share of it that is ${energy}. This design is at ${Math.round(share)} per cent and ${mass}.`}
        x={niceDomain(0, Math.max(runaway * 1.04, share * 1.15, 10))}
        y={niceDomain(0, Math.max(...points.map(([, y]) => y)), 5)}
        xLabel={`${result.energyLabel} share of takeoff mass, %`}
        yLabel="Takeoff mass, kg"
        series={[{ label: "Mass", points, main: true }]}
        limit={{ x: runaway, label: "No solution" }}
        point={{ at: [share, result.loadedKg], label: `Your design, ${mass}` }}
      />
    </figure>
  );
}
