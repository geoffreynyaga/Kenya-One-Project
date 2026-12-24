/*
 * The tail the chosen arm needs, from above and from the side, both to the
 * same scale. The surfaces are the constant-chord shapes the methods assume.
 */
import { Drawing, LINE } from "../../../components/chart/Drawing";
import { Figure } from "../../../components/sheet/Panel";
import type { TailSizingResult } from "../../../domain/tailSizing";

export default function TailGeometry({
  arm,
  result,
  rootRadius,
  tipRadius,
  wingChord,
  wingSpan,
}: {
  arm: number;
  result: TailSizingResult;
  rootRadius: number;
  tipRadius: number;
  wingChord: number;
  wingSpan: number;
}) {
  const { horizontal: tailplane, vertical: fin } = result;
  if (!(arm > 0) || !(wingSpan > 0) || !tailplane || !fin) return null;

  // Both views start a chord ahead of the wing's quarter chord, at zero.
  const left = -wingChord;
  const width = wingChord + arm + Math.max(tailplane.chord, fin.chord);
  const room = width * 0.07;
  const half = wingSpan / 2;
  const top = Math.max(rootRadius, tipRadius + fin.span) + room;

  const surface = (x: number, chord: number, span: number) =>
    `M ${x - chord / 4},${-span / 2} h ${chord} v ${span} h ${-chord} Z`;
  const cone = `M 0,${-rootRadius} L ${arm},${-tipRadius} V ${tipRadius} L 0,${rootRadius} Z`;

  return (
    <Figure
      id="tail-geometry"
      title="Tail from above and from the side"
      body="Drawn to scale at the arm shown. The arm runs from the quarter chord of the wing to the quarter chord of the tail. Both surfaces are drawn with one chord from root to tip, as the methods assume."
      cite="Gudmundsson Fig. 11-69"
    >
      <div className="grid max-w-[640px] items-center gap-8 sm:grid-cols-2">
        <Drawing
          label="Wing and tailplane from above"
          box={[left, -half - room / 2, width, wingSpan + room * 2.5]}
          labels={[
            { text: "Wing", x: wingChord, y: -half * 0.8, anchor: "start" },
            {
              text: `Tailplane ${tailplane.span.toFixed(2)} m by ${tailplane.chord.toFixed(2)} m`,
              x: left + width,
              y: -tailplane.span / 2 - room * 0.6,
              anchor: "end",
            },
            {
              text: `Tail arm ${arm.toFixed(2)} m`,
              x: arm / 2,
              y: half + room * 1.5,
            },
          ]}
        >
          <path {...LINE} className="text-ink-muted" d={cone} />
          <path
            {...LINE}
            className="fill-studio-panel text-ink-muted"
            d={surface(0, wingChord, wingSpan)}
          />
          <path
            {...LINE}
            className="fill-studio-panel text-ink"
            d={surface(arm, tailplane.chord, tailplane.span)}
            strokeWidth="2.5"
          />
          <path
            {...LINE}
            className="text-ink-faint"
            d={`M 0,${half + room * 0.8} H ${arm} M 0,${half + room * 0.5} v ${room * 0.6} M ${arm},${half + room * 0.5} v ${room * 0.6}`}
          />
        </Drawing>
        <Drawing
          label="Tail cone and fin from the side"
          box={[left, -top, width, top + rootRadius + room * 1.4]}
          labels={[
            {
              text: `Fin ${fin.span.toFixed(2)} m by ${fin.chord.toFixed(2)} m`,
              x: arm - fin.chord / 2,
              y: -tipRadius - fin.span / 2,
              anchor: "end",
            },
            {
              text: `Radius ${rootRadius.toFixed(2)} m`,
              x: 0,
              y: rootRadius + room * 0.6,
              anchor: "start",
            },
            {
              text: `Radius ${tipRadius.toFixed(2)} m`,
              x: left + width,
              y: tipRadius + room * 0.6,
              anchor: "end",
            },
          ]}
        >
          <path {...LINE} className="text-ink-muted" d={cone} />
          <path
            {...LINE}
            className="fill-studio-panel text-ink"
            d={`M ${arm - fin.chord / 4},${-tipRadius} v ${-fin.span} h ${fin.chord} v ${fin.span} Z`}
            strokeWidth="2.5"
          />
        </Drawing>
      </div>
    </Figure>
  );
}
