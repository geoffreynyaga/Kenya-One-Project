import { useState } from "react";

import { M_PER_FT } from "../../domain/constants";
import {
  heightLabel,
  type AltitudeProfile,
  type AltitudeUnit,
} from "../model/altitudeFields";
import type { PhaseId } from "../model/missionFields";
import { AltitudeLandscape } from "./AltitudeLandscape";
import { DragPart, Grip, useHeldScale } from "./DragPart";

const SEA = 418;
const TOP = 36;

function Measure({
  x,
  from,
  to,
  value,
  label,
  left = false,
}: {
  x: number;
  from: number;
  to: number;
  value: string;
  label: string;
  left?: boolean;
}) {
  const ink = left ? "#105778" : "#17543f";
  const centre = Math.min(361, Math.max(95, (from + to) / 2));
  const textX = x + (left ? -105 : 105);
  return (
    <g pointerEvents="none" fill={ink}>
      <path
        d={`M${x} ${from}V${to} M${x - 8} ${from}h16 M${x - 8} ${to}h16`}
        stroke={ink}
        strokeWidth="2.5"
      />
      {Math.abs(to - from) > 28 && (
        <path
          d={`M${x} ${Math.min(from, to)}l-5 11h10Z M${x} ${Math.max(from, to)}l-5 -11h10Z`}
        />
      )}
      <rect
        x={textX - 91}
        y={centre - 34}
        width="182"
        height="68"
        rx="8"
        fill="#fbfdf9"
        opacity=".94"
      />
      <text
        textAnchor="middle"
        x={textX}
        y={centre - 4}
        fontSize="23"
        fontWeight="650"
      >
        {value}
      </text>
      <text textAnchor="middle" x={textX} y={centre + 19} fontSize="15">
        {label}
      </text>
    </g>
  );
}

export function AltitudeFigure({
  profile,
  unit,
  onElevation,
  onCeiling,
  onPhase,
}: {
  profile: AltitudeProfile;
  unit: AltitudeUnit;
  onElevation: (metres: number) => void;
  onCeiling: (heightM: number) => void;
  onPhase: (id: PhaseId, heightM: number) => void;
}) {
  const [selected, select] = useState<PhaseId>();
  const phase =
    profile.phases.find((p) => p.id === selected) ?? profile.phases[0];
  const { elevationM, ceilingM } = profile;
  const perUnit = unit === "ft" ? M_PER_FT : 1;
  const format = (m: number) => heightLabel(m, unit);
  const tallest = Math.max(
    0,
    ceilingM ?? 0,
    ...profile.phases.map((p) => p.heightM ?? 0)
  );
  const elevation = elevationM ?? 0;
  // Reserve enough of the scene for small flight heights on high plateaus.
  // Heights above launch share one scale. The cliff is schematic.
  const scale = useHeldScale(1.25 * Math.max(tallest, -elevation, perUnit));
  const band = useHeldScale(
    scale.scale *
      2 **
        Math.max(
          0,
          Math.ceil(Math.log2((Math.abs(elevation) * 1.25) / scale.scale))
        )
  );
  const initialElevation = useHeldScale(elevation);
  const ground = SEA - (Math.max(0, elevation) / band.scale) * 155;
  // Expand low levels so the aircraft clears the launch flag. Invert the
  // same projection for pointer input, including the point at ground level.
  const y = (height: number) =>
    ground - Math.sqrt(height / scale.scale) * (ground - TOP);
  const sea = elevation < 0 ? y(-elevation) : SEA;
  const drag = (height: number, change: (m: number) => void) => ({
    text: format(height),
    value: height / perUnit,
    max: scale.scale / perUnit,
    valueAt: (p: { y: number }) =>
      (Math.max(0, (ground - p.y) / (ground - TOP)) ** 2 * scale.scale) /
      perUnit,
    onChange: (value: number) => change(value * perUnit),
    onHold: scale.onHold,
  });
  const height = phase.heightM;
  const valid = height !== null && height > 0;
  const flight = valid ? y(height) : ground;
  const aircraftScale = Math.max(0.3, Math.min(0.6, (ground - flight) / 68));
  const limit = ceilingM !== null && ceilingM > 0 ? y(ceilingM) : null;
  const asl = valid && elevationM !== null ? format(elevationM + height) : null;
  return (
    <div className="mx-auto w-full max-w-[1080px]">
      <div
        role="group"
        aria-label="Flight phase"
        className="mb-3 flex flex-wrap gap-2"
      >
        {profile.phases.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => select(p.id)}
            aria-pressed={p.id === phase.id}
            className="border border-rule px-3 py-2 text-body text-ink hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-panel"
          >
            {p.label}
          </button>
        ))}
      </div>
      <svg
        viewBox="0 0 920 500"
        role="group"
        aria-label="Flight altitude above sea level and launch ground"
        className="block w-full select-none overflow-hidden rounded-lg"
        fontSize="17"
        fill="#16374a"
      >
        <AltitudeLandscape ground={ground} sea={sea} />
        {limit !== null && ceilingM !== null && (
          <DragPart
            label="Maximum altitude on the drawing"
            {...drag(ceilingM, onCeiling)}
          >
            <path
              d={`M28 ${limit}H890`}
              stroke="#75432c"
              strokeDasharray="8 6"
              strokeWidth="2"
            />
            <path
              d={`M28 ${limit}H890`}
              stroke="transparent"
              strokeWidth="20"
            />
            <Grip x={887} y={limit} />
            <text
              x="30"
              y={limit - 12}
              fill="#683b25"
              fontWeight="600"
              stroke="#f8fbf7"
              strokeWidth="4"
              paintOrder="stroke"
            >
              Maximum · {format(ceilingM)} above launch
            </text>
          </DragPart>
        )}
        {valid && (
          <>
            <path
              d={`M232 ${flight}H687`}
              stroke="#204456"
              strokeWidth="2"
              strokeDasharray="4 5"
              pointerEvents="none"
            />
            {asl && (
              <Measure
                x={232}
                from={flight}
                to={sea}
                value={asl}
                label="Above sea level · ASL"
                left
              />
            )}
            <Measure
              x={687}
              from={flight}
              to={ground}
              value={format(height)}
              label="Above ground · AGL"
            />
          </>
        )}
        {elevationM !== null && (
          <text x="27" y={sea + 30} fontWeight="600" fill="white">
            Sea level · 0 {unit}
          </text>
        )}
        <DragPart
          label="Launch elevation on the drawing"
          text={format(elevation)}
          min={-scale.scale / perUnit}
          max={band.scale / perUnit}
          value={elevation / perUnit}
          valueAt={(p) =>
            (Math.min(0, initialElevation.scale) +
              ((SEA - p.y) * band.scale) / 155) /
            perUnit
          }
          onChange={(value) => onElevation(value * perUnit)}
          onHold={(held) => {
            initialElevation.onHold(held);
            band.onHold(held);
            scale.onHold(held);
          }}
        >
          <Grip x={474} y={ground} />
          <text x="474" y={ground + 36} fill="white" fontWeight="600">
            {elevationM === null
              ? "Set launch elevation"
              : "Launch · " + format(elevationM) + " ASL"}
          </text>
        </DragPart>
        <DragPart
          label={phase.label + " altitude on the drawing"}
          {...drag(valid ? height : 0, (m) => onPhase(phase.id, m))}
          min={0}
        >
          {valid ? (
            <g transform={`translate(544 ${flight}) scale(${aircraftScale})`}>
              <rect
                x={-92 / aircraftScale}
                y={-32 / aircraftScale}
                width={184 / aircraftScale}
                height={64 / aircraftScale}
                fill="transparent"
              />
              <path
                d="M-145 -8h49m-25 9h20m-36 10h43"
                stroke="white"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <g stroke="#243b42" strokeWidth="2.2" strokeLinejoin="round">
                <path
                  d="M-76 -26L-60 -25L-40 -7L27 -10Q66 -10 80 1Q74 12 24 12L-66 4Z"
                  fill="#ef572f"
                />
                <path d="M-27 2L43 0L-13 22L-51 17Z" fill="#bf381e" />
                <path d="M22 -9L45 -8L62 -1H19Z" fill="#fff" />
                <path d="M82 -16V18" strokeLinecap="round" strokeWidth="4" />
              </g>
            </g>
          ) : (
            <g transform={`translate(578 ${ground})`}>
              <Grip x={0} y={0} />
              <path
                d="M0 -18V-55m-8 8l8 -8 8 8"
                stroke="#b7361f"
                fill="none"
                strokeWidth="3"
              />
              <text
                textAnchor="middle"
                y="-68"
                fontWeight="600"
                stroke="white"
                strokeWidth="5"
                paintOrder="stroke"
              >
                Drag up to set {phase.label.toLowerCase()} height
              </text>
            </g>
          )}
        </DragPart>
      </svg>
      <div className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-1 text-body sm:hidden">
        <span>Launch {elevationM === null ? "—" : format(elevationM)}</span>
        <span>ASL {asl ?? "—"}</span>
        <span>AGL {valid ? format(height) : "—"}</span>
      </div>
    </div>
  );
}
