import {
  heightLabel,
  type AltitudeProfile,
  type AltitudeUnit,
} from "../model/altitudeFields";

const GROUND = 320;
const TOP = 60;
const LEFT = 130;
const RIGHT = 600;

/**
 * Level heights above the launch point, to vertical scale. Horizontal spacing
 * only gives the order of the phases.
 */
export function AltitudeFigure({
  profile,
  unit,
}: {
  profile: AltitudeProfile;
  unit: AltitudeUnit;
}) {
  const heights = [
    profile.ceilingM,
    ...profile.phases.map(({ heightM }) => heightM),
  ].filter((height) => height !== null);
  const tallest = Math.max(...heights, 0);
  if (tallest <= 0) return null;
  const y = (height: number) => GROUND - (height / tallest) * (GROUND - TOP);
  const width = (RIGHT - LEFT) / profile.phases.length;
  const level = profile.phases.map(({ heightM }) =>
    heightM !== null && heightM > 0 ? y(heightM) : null
  );
  const route = level
    .map((height, index) => {
      if (height === null) return "";
      const start = LEFT + index * width;
      const from = index ? level[index - 1] : GROUND;
      const takeoff = index ? "" : `M${start} ${GROUND}`;
      const climb = `${from === null ? "M" : "L"}${start + width * 0.18} ${height}`;
      const landing =
        index === level.length - 1 ? `L${start + width} ${GROUND}` : "";
      return `${takeoff}${climb}H${start + width * 0.82}${landing}`;
    })
    .join("");

  return (
    <svg
      viewBox="0 20 640 340"
      role="img"
      aria-label="Level heights above the launch point"
      className="mx-auto block max-h-[62vh] w-full max-w-[980px] font-mono"
      fill="none"
      fontSize="12"
    >
      <path d={`M${LEFT - 40} ${GROUND}H${RIGHT + 20}`} stroke="#14171a" />
      <text x={LEFT - 40} y={GROUND + 20} fill="#5a6068">
        Launch point
        {profile.elevationM === null
          ? ""
          : `, ${heightLabel(profile.elevationM, unit)} above sea level`}
      </text>
      {profile.ceilingM !== null && profile.ceilingM > 0 ? (
        <>
          <path
            d={`M${LEFT - 40} ${y(profile.ceilingM)}H${RIGHT + 20}`}
            stroke="#14171a"
            strokeDasharray="7 5"
          />
          <text
            x={LEFT - 40}
            y={y(profile.ceilingM) - 8}
            fill="#14171a"
          >
            Maximum {heightLabel(profile.ceilingM, unit)} above launch
          </text>
        </>
      ) : null}
      <path
        d={route}
        stroke="#e8452b"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {profile.phases.map(({ id, label, heightM }, index) => {
        const middle = LEFT + (index + 0.5) * width;
        if (heightM === null || heightM <= 0)
          return (
            <text key={id} x={middle} y={GROUND - 12} textAnchor="middle" fill="#b7361f">
              {label} not set
            </text>
          );
        return (
          <g key={id}>
            <text
              x={middle}
              y={y(heightM) + 22}
              textAnchor="middle"
              fill="#14171a"
            >
              {label}
            </text>
            <text
              x={middle}
              y={y(heightM) + 40}
              textAnchor="middle"
              fill="#b7361f"
            >
              {heightLabel(heightM, unit)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
