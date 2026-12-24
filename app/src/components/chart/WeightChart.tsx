import tokens from "../../design-tokens";
import { LineChart, niceDomain, type Point } from "./LineChart";

export interface WeightMethod {
  name: string;
  /** Where this method's answer equals the guess, lb. */
  weight: number;
  curve: readonly number[];
  dash?: string;
}

const pounds = (value: number) =>
  `${Math.round(value).toLocaleString("en-US")}`;

/** What each method calculates from a guessed takeoff weight. */
export function WeightChart({
  methods,
  guesses,
  chosen,
  ground,
}: {
  methods: readonly WeightMethod[];
  guesses: readonly number[];
  chosen: string;
  ground?: string;
}) {
  const weights = methods.map(({ weight }) => weight);
  const x = niceDomain(
    Math.min(...weights) * 0.75,
    Math.max(...weights) * 1.25,
    8
  );
  const series = methods.map(({ name, curve, dash }) => ({
    label: name,
    main: name === chosen,
    dash: name === chosen ? undefined : dash,
    points: guesses.map((guess, i): Point => [guess, curve[i]]),
  }));
  const heights = series.flatMap(({ points }) =>
    points
      .filter(([at, value]) => at >= x[0] && at <= x[1] && value > 0)
      .map(([, value]) => value)
      .filter(Number.isFinite)
  );
  const [low] = niceDomain(Math.min(...heights), Math.max(...heights), 5);
  // A light aircraft's curves climb without limit at low guesses.
  const high = Math.min(Math.max(...heights), Math.max(...weights) * 1.6);
  const y: Point = [low, high];
  const answer = methods.find(({ name }) => name === chosen);
  const sorted = [...methods].sort((a, b) => a.weight - b.weight);

  return (
    <LineChart
      label={`Takeoff weight from ${methods.length} methods. The lines cross the guess at ${sorted
        .map(({ name, weight }) => `${pounds(weight)} pounds for ${name}`)
        .join(", ")}.`}
      x={x}
      y={y}
      xLabel="Weight guessed, lb"
      yLabel="Weight calculated, lb"
      series={series}
      ground={ground}
      point={
        answer
          ? {
              at: [answer.weight, answer.weight],
              label: `${answer.name}, ${pounds(answer.weight)} lb`,
              below: true,
            }
          : undefined
      }
      behind={(scale) => {
        const from = Math.max(x[0], y[0]);
        const to = Math.min(x[1], y[1]);
        return (
          <>
            <path
              d={`M${scale.x(from)} ${scale.y(from)}L${scale.x(to)} ${scale.y(to)}`}
              stroke={tokens.colors.ink.faint}
              strokeWidth={1.5}
              strokeDasharray="3 5"
            />
            <text
              x={scale.x(to) + 12}
              y={scale.y(to) + 16}
            >
              Guess equals result
            </text>
          </>
        );
      }}
    />
  );
}
