import { toText } from "../model/fields";
import { DragPart, Grip, useHeldScale } from "./DragPart";

const HOME = { x: 260, y: 210 };
const RADIUS = 160;

const head = (x: number, y: number, direction: 1 | -1) =>
  `M${x - 9 * direction} ${y - 5}L${x} ${y}L${x - 9 * direction} ${y + 5}`;

/**
 * The route against distance rings, with the site to drag in or out. At rest
 * the site sits on the third ring, and the labels carry the scale. The route's shape and bearing are
 * not known, so the legs are drawn as plain lines.
 */
export function RangeFigure({
  outboundKm,
  returnKm,
  returns,
  onOutbound,
}: {
  outboundKm: number;
  returnKm: number | null;
  returns: boolean;
  onOutbound: (km: number) => void;
}) {
  const { scale, onHold } = useHeldScale((outboundKm * 4) / 3);
  const site = HOME.x + (outboundKm / scale) * RADIUS;
  return (
    <svg
      viewBox="90 30 500 360"
      role="group"
      aria-label={`Outbound ${toText(outboundKm)} km${
        returnKm ? `, return ${toText(returnKm)} km` : ""
      }`}
      className="mx-auto block max-h-[62vh] w-full max-w-[900px] font-mono"
      fill="none"
    >
      {[0.25, 0.5, 0.75, 1].map((share) => (
        <g key={share}>
          <circle
            cx={HOME.x}
            cy={HOME.y}
            r={RADIUS * share}
            stroke="#c9ccd0"
            strokeDasharray="4 4"
          />
          <text
            x={HOME.x}
            y={HOME.y - RADIUS * share - 5}
            textAnchor="middle"
            fontSize="10.5"
            fill="#5a6068"
          >
            {toText(scale * share, 1)} km
          </text>
        </g>
      ))}
      <path
        d={`M${HOME.x} ${HOME.y - 7}H${site}${head(site, HOME.y - 7, 1)}`}
        stroke="#e8452b"
        strokeWidth="2"
      />
      {returns ? (
        <path
          d={`M${site} ${HOME.y + 7}H${HOME.x}${head(HOME.x, HOME.y + 7, -1)}`}
          stroke={returnKm ? "#14171a" : "#a6abb1"}
          strokeWidth="1.6"
          strokeDasharray={returnKm ? undefined : "5 5"}
        />
      ) : null}
      <circle cx={HOME.x} cy={HOME.y} r="4" fill="#14171a" />
      <g fontSize="12" fill="#14171a">
        <text x={HOME.x - 12} y={HOME.y + 4} textAnchor="end">
          Launch
        </text>
        <text x={site + 14} y={HOME.y + 4}>
          Site
        </text>
        <text x={site + 14} y={HOME.y - 24} fill="#b7361f">
          Out {toText(outboundKm)} km
        </text>
        {returns ? (
          <text x={site + 14} y={HOME.y + 32}>
            {returnKm
              ? `Back ${toText(returnKm)} km`
              : "Return distance not entered"}
          </text>
        ) : null}
      </g>
      <DragPart
        label="Outbound distance on the drawing"
        text={`${toText(outboundKm)} km`}
        value={outboundKm}
        max={scale}
        valueAt={({ x, y }) =>
          (Math.hypot(x - HOME.x, y - HOME.y) / RADIUS) * scale
        }
        onChange={onOutbound}
        onHold={onHold}
      >
        <Grip x={site} y={HOME.y} />
      </DragPart>
    </svg>
  );
}
