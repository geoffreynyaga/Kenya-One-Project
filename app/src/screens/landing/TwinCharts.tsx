import {
  LineChart,
  niceDomain,
  type Point,
} from "../../components/chart/LineChart";
import { WeightChart } from "../../components/chart/WeightChart";
import type { MissionCurveField } from "../../containers/performanceConstraints/missionCompute";
import tokens from "../../design-tokens";
import { twinEnvelope, twinPower, twinWeight } from "./exampleTwin";

const { colors } = tokens;
const whole = (value: number) => Math.round(value).toLocaleString("en-US");

export function TwinWeightChart() {
  const { methods, guesses } = twinWeight();
  return (
    <WeightChart
      methods={methods}
      guesses={guesses}
      chosen="Raymer"
      ground={colors.studio.panel}
    />
  );
}

export function TwinPowerChart() {
  const { curves, needed, wingLoading } = twinPower();
  const climb = needed.rateOfClimb;
  const line = (key: MissionCurveField) =>
    curves.map((at): Point => [at.wingLoading, at[key]]);
  return (
    <LineChart
      label={`Engine power needed against wing loading. At ${wingLoading} pounds per square foot, on the 61 knot stall limit, rate of climb needs the most at ${whole(climb)} horsepower.`}
      x={[10, 32]}
      y={[300, 700]}
      xLabel="Wing loading, lb/ft²"
      yLabel="Power needed, hp"
      ground={colors.studio.panel}
      limit={{ x: wingLoading, label: "Stall limit, 61 kt" }}
      point={{ at: [wingLoading, climb], label: `Your design, ${whole(climb)} hp` }}
      series={[
        { label: "Climb", points: line("bhpRateOfClimbSeaLevel"), main: true },
        { label: "Turn", points: line("bhpTurnSeaLevel"), dash: "8 5" },
        { label: "Takeoff", points: line("bhpGroundRunSeaLevel") },
        { label: "Ceiling", points: line("bhpServiceCeilingSeaLevel"), dash: "2 5" },
        { label: "Cruise", points: line("bhpCruiseSeaLevel"), dash: "12 4 2 4" },
      ]}
    />
  );
}

export function TwinEnvelopeChart() {
  const { inputs, derived, points } = twinEnvelope();
  const { limitLoadFactor: limit, cruiseSpeedKcas: cruise } = inputs;
  const { cornerSpeedKcas: corner, diveSpeedKcas: dive } = derived;
  const sorted = [...points].sort((a, b) => a.speedKcas - b.speedKcas);
  const outline: Point[] = [
    ...sorted.map((at): Point => [at.speedKcas, at.upperLoadFactor]),
    ...sorted
      .reverse()
      .map((at): Point => [at.speedKcas, at.lowerLoadFactor]),
  ];
  return (
    <LineChart
      label={`Flight envelope. Load limits run from plus ${limit} to minus ${Math.abs(derived.maxNegativeLoadFactor).toFixed(2)} g, with the corner at ${corner.toFixed(1)} knots, cruise at ${cruise} and dive at ${whole(dive)}.`}
      x={niceDomain(0, dive)}
      y={[-2, 4.5]}
      xLabel="Airspeed, kt"
      yLabel="Load factor, g"
      ground={colors.studio.panel}
      series={[]}
      point={{
        at: [corner, limit],
        label: `Corner, ${corner.toFixed(1)} kt at ${limit} g`,
      }}
      behind={({ x, y }) => (
        <>
          <polygon
            points={outline.map(([px, py]) => `${x(px)},${y(py)}`).join(" ")}
            fill={colors.field}
            stroke={colors.ink.DEFAULT}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
          <path d={`M${x(0)} ${y(0)}H${x(dive)}`} stroke={colors.ink.faint} />
          <path
            d={`M${x(cruise)} ${y(limit)}V${y(derived.maxNegativeLoadFactor)}`}
            stroke={colors.ink.muted}
            strokeWidth={1.5}
            strokeDasharray="3 5"
          />
          <text
            x={x(cruise)}
            y={y(derived.maxNegativeLoadFactor) + 22}
            textAnchor="middle"
          >
            Cruise, {cruise} kt
          </text>
          <text x={x(dive)} y={y(limit) - 12} textAnchor="end">
            Dive, {whole(dive)} kt
          </text>
        </>
      )}
    />
  );
}
