/*
 * The wing drawn from the entries, from above and from the front, both to the
 * same scale. A sweep typed as 24 instead of 2.4 shows up here at once.
 */
import { Figure } from "../../components/sheet/Panel";

const rad = (deg: number) => (deg * Math.PI) / 180;

export interface WingPlanformProps {
  /** Full span, m. */
  spanM: number;
  rootChordM: number;
  tipChordM: number;
  /** Mean aerodynamic chord and the station it sits at, m. */
  meanChordM: number;
  yMgcM: number;
  sweepLeadingEdgeDeg: number;
  dihedralDeg: number;
  incidenceDeg: number;
  twistDeg: number;
}

interface Label {
  text: string;
  /** Position on the drawing, in metres. */
  x: number;
  y: number;
  anchor?: "start" | "middle" | "end";
}

const SHIFT = {
  start: "translate(0, -50%)",
  middle: "translate(-50%, -50%)",
  end: "translate(-100%, -50%)",
};

/** A drawing in metres, with its labels at reading size over it. */
function Drawing({
  label,
  box: [left, top, width, height],
  labels,
  children,
}: {
  label: string;
  box: [left: number, top: number, width: number, height: number];
  labels: Label[];
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <svg
        aria-label={label}
        className="block w-full"
        role="img"
        viewBox={`${left} ${top} ${width} ${height}`}
      >
        {children}
      </svg>
      {labels.map(({ text, x, y, anchor = "middle" }) => (
        <span
          key={text}
          className="absolute whitespace-nowrap px-1 text-small text-ink-body"
          style={{
            insetInlineStart: `${((x - left) / width) * 100}%`,
            insetBlockStart: `${((y - top) / height) * 100}%`,
            transform: SHIFT[anchor],
          }}
        >
          {text}
        </span>
      ))}
    </div>
  );
}

const LINE = {
  fill: "none",
  stroke: "currentColor",
  vectorEffect: "non-scaling-stroke",
} as const;

export default function WingPlanform({
  spanM,
  rootChordM,
  tipChordM,
  meanChordM,
  yMgcM,
  sweepLeadingEdgeDeg,
  dihedralDeg,
  incidenceDeg,
  twistDeg,
}: WingPlanformProps) {
  const half = spanM / 2;
  if (!(half > 0) || !(rootChordM > 0)) return null;

  const tipLe = half * Math.tan(rad(sweepLeadingEdgeDeg));
  const tipTe = tipLe + tipChordM;
  const mgcLe = yMgcM * Math.tan(rad(sweepLeadingEdgeDeg));
  const rise = half * Math.tan(rad(dihedralDeg));

  // Room around the wing for its labels.
  const side = half * 0.04;
  const room = spanM * 0.06;
  const left = -half - side;
  const width = spanM + side * 2;
  const back = Math.max(rootChordM, tipTe);
  const high = Math.max(rise, 0) + room;
  const low = Math.max(-rise, 0) + room / 2;

  const outline = (sign: 1 | -1) =>
    `M 0,0 L ${sign * half},${tipLe} L ${sign * half},${tipTe} L 0,${rootChordM} Z`;

  return (
    <Figure
      id="wing-planform"
      title="Wing from above and from the front"
      body="Drawn to scale from the entries. The heavy line is the mean chord at its station along the span, where the airfoil data is read and the bending moment is taken."
      aside={`Incidence ${incidenceDeg}°, twist ${twistDeg}°`}
    >
      <Drawing
        label="Wing plan view"
        box={[left, -room * 2, width, back + room * 3]}
        labels={[
          { text: `Span ${spanM.toFixed(2)} m`, x: 0, y: -room * 1.5 },
          {
            text: `Root ${rootChordM.toFixed(2)} m`,
            x: 0,
            y: rootChordM * 0.5,
            anchor: "start",
          },
          {
            text: `Tip ${tipChordM.toFixed(2)} m`,
            x: half,
            y: tipTe + room * 0.7,
            anchor: "end",
          },
          {
            text: `Mean chord ${meanChordM.toFixed(2)} m`,
            x: -yMgcM,
            y: mgcLe + meanChordM + room * 0.7,
          },
          {
            text: `Sweep ${sweepLeadingEdgeDeg}°`,
            x: -half * 0.7,
            y: Math.min(tipLe * 0.7, 0) - room * 0.4,
          },
        ]}
      >
        {([1, -1] as const).map((sign) => (
          <path
            key={sign}
            className="fill-studio-panel text-ink"
            d={outline(sign)}
            stroke="currentColor"
            strokeLinejoin="round"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <path
          {...LINE}
          className="text-ink"
          d={`M ${-yMgcM},${mgcLe} v ${meanChordM}`}
          strokeWidth="3"
        />
        <path
          {...LINE}
          className="text-ink-faint"
          d={`M ${-half},${-room} H ${half} M ${-half},${-room * 1.25} v ${room * 0.5} M ${half},${-room * 1.25} v ${room * 0.5}`}
        />
      </Drawing>
      <Drawing
        label="Wing front view"
        box={[left, -high, width, high + low]}
        labels={[
          {
            text: `Dihedral ${dihedralDeg}°`,
            x: half * 0.75,
            y: -Math.max(rise, 0) - room * 0.5,
          },
        ]}
      >
        <path
          {...LINE}
          className="text-ink"
          d={`M ${-half},${-rise} L 0,0 L ${half},${-rise}`}
          strokeLinejoin="round"
          strokeWidth="3"
        />
        <path
          {...LINE}
          className="text-ink-faint"
          d={`M ${-half},0 H ${half}`}
          strokeDasharray="4 4"
        />
      </Drawing>
    </Figure>
  );
}
