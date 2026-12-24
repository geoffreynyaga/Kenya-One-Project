/*
 * The tail the chosen arm needs, on the aircraft it belongs to. The side view
 * is over the plan view, on one scale and at the same nose-to-tail position.
 */
import { Drawing, LINE } from "../../../components/chart/Drawing";
import { Figure } from "../../../components/sheet/Panel";
import type { TailSizingInputs, TailSizingResult } from "../../../domain/tailSizing";
import {
  AircraftSide,
  coneBend,
  noseLength,
  sectionPath,
  sideHeights,
  surfaceEdges,
} from "../AircraftSide";

/** What other sheets hold about the shape of the aircraft. */
export interface TailSurroundings {
  fuselageLength: number;
  wingTaper: number;
  wingSweepDeg: number;
  wingThicknessRatio: number;
  tailplaneTaper: number;
  tailplaneSweepDeg: number;
  finTaper: number;
  finSweepDeg: number;
}

const meters = (value: number) => `${value.toFixed(2)} m`;

export default function TailGeometry({
  inputs: { meanChord, span: wingSpan, rootRadius, tipRadius },
  result: { arm, horizontal: tailplane, vertical: fin },
  surroundings,
}: {
  inputs: TailSizingInputs;
  result: TailSizingResult;
  surroundings: TailSurroundings;
}) {
  if (!(arm > 0) || !(wingSpan > 0) || !tailplane || !fin) return null;

  const wingAt = surfaceEdges(
    {
      chord: meanChord,
      taper: surroundings.wingTaper,
      sweepDeg: surroundings.wingSweepDeg,
    },
    wingSpan / 2,
    0
  );
  const tailplaneAt = surfaceEdges(
    {
      chord: tailplane.chord,
      taper: surroundings.tailplaneTaper,
      sweepDeg: surroundings.tailplaneSweepDeg,
    },
    tailplane.span / 2,
    arm
  );
  const finShape = {
    ...fin,
    taper: surroundings.finTaper,
    sweepDeg: surroundings.finSweepDeg,
  };
  const finAt = surfaceEdges(finShape, fin.span, arm);

  // The tail closes the fuselage, so the length left over is ahead of the wing.
  const end = Math.max(finAt(0)[1], tailplaneAt(0)[1], arm + tipRadius);
  const leastNose = Math.max(-wingAt(0)[0], 0) + rootRadius * 2;
  const nose = Math.max(surroundings.fuselageLength - end, leastNose);
  const stretched = surroundings.fuselageLength - end < leastNose;

  const back = Math.max(
    end,
    finAt(fin.span)[1],
    tailplaneAt(tailplane.span / 2)[1]
  );
  const length = nose + back;
  const room = length * 0.05;
  // On a phone the labels between the wing and the tail no longer fit.
  const shortArm = arm < length * 0.38;
  const heights = sideHeights(rootRadius, tipRadius);
  const top = heights.finRoot - fin.span;
  const finMiddle = heights.finRoot - fin.span / 2;

  const half = tailplane.span / 2;
  const cut = Math.min(wingSpan / 2, Math.max(half, rootRadius * 2) + room);
  const cropped = cut < wingSpan / 2;
  const armLine = rootRadius + room * 2;
  const plan = armLine + room + cut;

  const [cutLeading, cutTrailing] = wingAt(cut);
  const wave = cropped ? room * 0.35 : 0;
  const wing = [
    `M ${wingAt(0)[0]},0 L ${cutLeading},${-cut}`,
    `C ${cutLeading + (cutTrailing - cutLeading) / 3},${-cut - wave} ${cutTrailing - (cutTrailing - cutLeading) / 3},${-cut + wave} ${cutTrailing},${-cut}`,
    `L ${wingAt(0)[1]},0 L ${cutTrailing},${cut}`,
    `C ${cutTrailing - (cutTrailing - cutLeading) / 3},${cut + wave} ${cutLeading + (cutTrailing - cutLeading) / 3},${cut - wave} ${cutLeading},${cut} Z`,
  ].join(" ");

  const front = noseLength(nose, rootRadius);
  const r = rootRadius;
  const { aft } = coneBend(front, arm, -r, -tipRadius);
  const { forward } = coneBend(front, arm, r, tipRadius);
  const fuselage = [
    `M ${-nose},0 C ${-nose},${-r * 0.6} ${-nose + front * 0.4},${-r} ${-nose + front * 0.85},${-r}`,
    `${aft} L ${arm},${-tipRadius} Q ${end},${-tipRadius} ${end},0`,
    `Q ${end},${tipRadius} ${arm},${tipRadius} ${forward} L ${-nose + front * 0.85},${r}`,
    `C ${-nose + front * 0.4},${r} ${-nose},${r * 0.6} ${-nose},0 Z`,
  ].join(" ");

  const [rootLeading, rootTrailing] = tailplaneAt(0);
  const [tipLeading, tipTrailing] = tailplaneAt(half);
  const [finLeading, finTrailing] = finAt(0);
  const bracket = back + room * 0.6;
  const tick = room * 0.2;
  const extent = (from: number, to: number) =>
    `M ${bracket},${from} V ${to} M ${bracket - tick},${from} h ${tick * 2} M ${bracket - tick},${to} h ${tick * 2}`;

  const box: [number, number, number, number] = [
    -nose - room * 0.1,
    top - room * 0.2,
    length + room * 1.1,
    plan + cut + wave - top + room * 0.4,
  ];

  return (
    <Figure
      id="tail-geometry"
      title="Tail from the side and from above"
      body="Drawn to scale at the arm shown. The dots are the quarter chords of the wing and the tail, and the arm runs between them. The chords given are mean chords. The methods assume one chord from root to tip, and the taper and sweep drawn are the values the other sheets hold. The fuselage has its length and its two radii, and it ends at the tail. The curve of the nose, the windows, the upward slope of the tail cone and the height of the wing are for illustration only."
      cite="Gudmundsson Fig. 11-69"
      aside={
        stretched
          ? `The fuselage is drawn longer than its ${meters(surroundings.fuselageLength)} to reach this tail`
          : undefined
      }
    >
      <div className="max-w-[860px] pb-7 pr-[92px] pt-2">
        <Drawing
          label={`Aircraft from the side and from above. The tail arm is ${meters(arm)}. The tailplane is ${meters(tailplane.span)} by ${meters(tailplane.chord)} and the fin is ${meters(fin.span)} by ${meters(fin.chord)}.`}
          box={box}
          labels={[
            {
              text: `Fin\n${meters(fin.span)} high\n${meters(fin.chord)} chord`,
              x: bracket + tick,
              y: finMiddle,
              anchor: "start",
            },
            {
              text: `Tailplane\n${meters(tailplane.span)} span\n${meters(tailplane.chord)} chord`,
              x: bracket + tick,
              y: plan,
              anchor: "start",
            },
            {
              text: `Radius ${meters(rootRadius)}`,
              x: 0,
              y: -rootRadius - room * 0.9,
              anchor: shortArm ? "end" : "middle",
            },
            {
              text: `Radius ${meters(tipRadius)}`,
              x: arm,
              y: Math.max(
                heights.tail + tipRadius + room * 0.7,
                finMiddle + room * 3.2
              ),
              anchor: "start",
            },
            shortArm
              ? {
                  text: `Tail arm ${meters(arm)}`,
                  x: arm + tick,
                  y: armLine,
                  anchor: "start",
                }
              : {
                  text: `Tail arm ${meters(arm)}`,
                  x: arm / 2,
                  y: armLine - room * 0.6,
                },
            {
              text: cropped ? "Wing, tips not shown" : "Wing",
              x: cutLeading,
              y: plan + cut + room * 0.8,
              anchor: "start",
            },
          ]}
        >
          <AircraftSide
            arm={arm}
            end={end}
            fin={finShape}
            nose={nose}
            rootRadius={rootRadius}
            tailplaneChord={tailplane.chord}
            tipRadius={tipRadius}
            wingChord={meanChord}
            wingThicknessRatio={surroundings.wingThicknessRatio}
          />
          <g transform={`translate(0 ${plan})`}>
            <path
              {...LINE}
              className="fill-studio-canvas text-ink-muted"
              d={wing}
              strokeLinejoin="round"
              strokeWidth="1.25"
            />
            <path
              {...LINE}
              className="fill-studio-canvas text-ink-muted"
              d={fuselage}
              strokeLinejoin="round"
              strokeWidth="1.25"
            />
            <path
              {...LINE}
              className="fill-studio-panel text-ink"
              d={`M ${rootLeading},0 L ${tipLeading},${-half} H ${tipTrailing} L ${rootTrailing},0 L ${tipTrailing},${half} H ${tipLeading} Z`}
              strokeLinejoin="round"
              strokeWidth="2.25"
            />
            <path
              {...LINE}
              className="fill-studio-panel text-ink"
              d={sectionPath(finLeading, finTrailing - finLeading, fin.chord * 0.1)}
              strokeWidth="1.25"
            />
          </g>
          <path
            {...LINE}
            className="text-ink-muted"
            d={`M 0,${heights.wing} V ${plan} M ${arm},${heights.tail} V ${plan}`}
            strokeDasharray="4 4"
          />
          <path
            {...LINE}
            className="text-ink"
            d={`M 0,${armLine} H ${arm} M 0,${armLine - tick} v ${tick * 2} M ${arm},${armLine - tick} v ${tick * 2}`}
            strokeWidth="1.5"
          />
          <path
            {...LINE}
            className="text-ink-muted"
            d={`${extent(top, heights.finRoot)} ${extent(plan - half, plan + half)} M 0,0 V ${-rootRadius - room * 0.4}`}
          />
          <path
            {...LINE}
            className="text-ink"
            d={`M 0,${heights.wing} h 0 M ${arm},${heights.tail} h 0 M 0,${plan} h 0 M ${arm},${plan} h 0`}
            strokeLinecap="round"
            strokeWidth="7"
          />
        </Drawing>
      </div>
    </Figure>
  );
}
