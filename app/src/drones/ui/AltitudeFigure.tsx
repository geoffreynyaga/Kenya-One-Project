import { M_PER_FT } from "../../domain/constants";
import {
  heightLabel,
  type AltitudeProfile,
  type AltitudeUnit,
} from "../model/altitudeFields";
import type { PhaseId } from "../model/missionFields";
import { DragPart, Grip, useHeldScale } from "./DragPart";

const GROUND = 320;
const TOP = 60;
const GAUGE = -10;
const LEFT = 130;
const RIGHT = 600;

/** Lowest top of the sea level gauge, in the unit on show. */
const GAUGE_REACH = { m: 500, ft: 2000 };

/**
 * Level heights above the launch point, to vertical scale, each one draggable.
 * Horizontal spacing only gives the order of the phases. The gauge beside them
 * has its own scale, since a launch site can stand far above the sea.
 */
export function AltitudeFigure({
  profile,
  unit,
  onElevation,
  onCeiling,
  onPhase,
}: {
  profile: AltitudeProfile;
  unit: AltitudeUnit;
  /** All heights are passed in metres. */
  onElevation: (metres: number) => void;
  onCeiling: (heightM: number) => void;
  onPhase: (id: PhaseId, heightM: number) => void;
}) {
  const perUnit = unit === "ft" ? M_PER_FT : 1;
  const heights = [
    profile.ceilingM,
    ...profile.phases.map(({ heightM }) => heightM),
  ].filter((height) => height !== null);
  const tallest = Math.max(...heights, 0);
  const { scale, onHold } = useHeldScale(1.25 * tallest);
  const elevation = profile.elevationM ?? 0;
  const least = GAUGE_REACH[unit] * perUnit;
  const gauge = useHeldScale(
    least * 2 ** Math.max(0, Math.floor(Math.log2(elevation / least)) + 1)
  );
  if (tallest <= 0) return null;

  const y = (height: number, top = scale) =>
    GROUND - (height / top) * (GROUND - TOP);
  const drag = (
    metres: number,
    top: number,
    onMetres: (metres: number) => void
  ) => ({
    text: heightLabel(metres, unit),
    value: metres / perUnit,
    max: top / perUnit,
    valueAt: (point: { y: number }) =>
      (((GROUND - point.y) / (GROUND - TOP)) * top) / perUnit,
    onChange: (value: number) => onMetres(value * perUnit),
  });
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
  const site = y(Math.max(elevation, 0), gauge.scale);

  return (
    <svg
      viewBox="-50 20 690 340"
      role="group"
      aria-label="Level heights above the launch point"
      className="mx-auto block max-h-[62vh] w-full max-w-[980px] font-mono"
      fill="none"
      fontSize="12"
    >
      <path d={`M${GAUGE} ${GROUND}V${TOP}`} stroke="#c9ccd0" strokeWidth="6" />
      <path
        d={`M${GAUGE} ${GROUND}V${site}`}
        stroke="#14171a"
        strokeWidth="6"
      />
      <text x={GAUGE} y={TOP - 10} textAnchor="middle" fill="#5a6068">
        {heightLabel(gauge.scale, unit)}
      </text>
      <text x={GAUGE} y={GROUND + 20} textAnchor="middle" fill="#5a6068">
        Sea level
      </text>
      {profile.elevationM === null ? null : (
        <DragPart
          label="Launch elevation on the drawing"
          {...drag(elevation, gauge.scale, onElevation)}
          min={0}
          onHold={gauge.onHold}
        >
          <Grip x={GAUGE} y={site} />
        </DragPart>
      )}

      <path d={`M${LEFT - 40} ${GROUND}H${RIGHT + 20}`} stroke="#14171a" />
      <text x={LEFT - 40} y={GROUND + 20} fill="#5a6068">
        Launch point
        {profile.elevationM === null
          ? ""
          : `, ${heightLabel(profile.elevationM, unit)} above sea level`}
      </text>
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
              y={y(heightM) + 28}
              textAnchor="middle"
              fill="#14171a"
            >
              {label}
            </text>
            <text
              x={middle}
              y={y(heightM) + 46}
              textAnchor="middle"
              fill="#b7361f"
            >
              {heightLabel(heightM, unit)}
            </text>
            <DragPart
              label={`${label} altitude on the drawing`}
              {...drag(heightM, scale, (metres) => onPhase(id, metres))}
              onHold={onHold}
            >
              <Grip x={middle} y={y(heightM)} />
            </DragPart>
          </g>
        );
      })}
      {profile.ceilingM !== null && profile.ceilingM > 0 ? (
        <>
          <path
            d={`M${LEFT - 40} ${y(profile.ceilingM)}H${RIGHT + 20}`}
            stroke="#14171a"
            strokeDasharray="7 5"
          />
          <text x={LEFT - 40} y={y(profile.ceilingM) - 16} fill="#14171a">
            Maximum {heightLabel(profile.ceilingM, unit)} above launch
          </text>
          <DragPart
            label="Maximum altitude on the drawing"
            {...drag(profile.ceilingM, scale, onCeiling)}
            onHold={onHold}
          >
            <Grip x={RIGHT + 20} y={y(profile.ceilingM)} />
          </DragPart>
        </>
      ) : null}
    </svg>
  );
}
