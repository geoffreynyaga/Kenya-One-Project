/*
 * Sadraey's Figure 12.12 — the control surface angle of attack effectiveness
 * parameter, τ, against the control-surface-to-lifting-surface chord ratio.
 *
 * The book is explicit that one curve serves all three surfaces: "Figure 12.12
 * is a general representative of the control surface effectiveness, it may be
 * applied to the aileron (τa), elevator (τe), and rudder (τr)." So the aileron,
 * elevator and rudder sheets all read off this same guide.
 *
 * The workbook reads the figure by eye and types the answer in. This reads it
 * for you and shows where you are on the curve, but it never writes the input
 * on its own — applying a value is a click, because a chart read is a judgement
 * and the sheet should record that you made it.
 */
import { SheetChart } from "../../components/chart/SheetChart";
import { QUIET_BUTTON } from "../../components/sheet/quietButton";

/*
 * Digitised from the printed figure by tracing the curve's own pixels, not by
 * eye: the gridlines at τ = 0.1…0.8 and chord ratio 0.1…0.7 give the scale, and
 * the samples below are medians of the traced curve taken clear of the
 * gridlines it crosses. The trace is strictly increasing, as the curve is.
 *
 * Source: Sadraey, Aircraft Design: A Systems Engineering Approach (Wiley,
 * 2012), Figure 12.12, printed page 659.
 * @link plans/astra/upgrade/extracted/sadraey-systems-engineering/chapter_13_design-of-control-surfaces/p0682.png
 *
 * Read back against the workbook, which reads the same figure by eye: at a
 * chord ratio of 0.20 this gives τ = 0.401 where the aileron sheet types 0.41,
 * and at 0.30 it gives 0.507 where the rudder sheet types 0.51.
 */
const CURVE: Array<[number, number]> = [
  [0.05, 0.16],
  [0.075, 0.219],
  [0.1, 0.262],
  [0.125, 0.306],
  [0.15, 0.342],
  [0.175, 0.375],
  [0.2, 0.401],
  [0.225, 0.434],
  [0.25, 0.462],
  [0.275, 0.483],
  [0.3, 0.507],
  [0.325, 0.531],
  [0.35, 0.553],
  [0.375, 0.572],
  [0.4, 0.588],
  [0.425, 0.611],
  [0.45, 0.631],
  [0.475, 0.649],
  [0.5, 0.665],
  [0.525, 0.685],
  [0.55, 0.704],
  [0.575, 0.721],
  [0.6, 0.736],
  [0.625, 0.755],
  [0.65, 0.773],
  [0.675, 0.791],
];

const FIRST = CURVE[0];
const LAST = CURVE[CURVE.length - 1];

/** τ at a chord ratio, or null where the printed figure does not reach. */
export function tauAtChordRatio(ratio: number): number | null {
  if (!Number.isFinite(ratio) || ratio < FIRST[0] || ratio > LAST[0]) {
    return null;
  }
  for (let i = 1; i < CURVE.length; i += 1) {
    const [x0, y0] = CURVE[i - 1];
    const [x1, y1] = CURVE[i];
    if (ratio <= x1) {
      return y0 + ((y1 - y0) * (ratio - x0)) / (x1 - x0);
    }
  }
  return LAST[1];
}

/** The chord ratio that delivers a wanted τ, reading the figure backwards. */
export function chordRatioForTau(tau: number): number | null {
  if (!Number.isFinite(tau) || tau < FIRST[1] || tau > LAST[1]) return null;
  for (let i = 1; i < CURVE.length; i += 1) {
    const [x0, y0] = CURVE[i - 1];
    const [x1, y1] = CURVE[i];
    if (tau <= y1) {
      return x0 + ((x1 - x0) * (tau - y0)) / (y1 - y0);
    }
  }
  return LAST[0];
}

const nf = (value: number, digits = 3) =>
  Number.isFinite(value) ? value.toFixed(digits) : "—";

function Reading({
  label,
  value,
  note,
  apply,
}: {
  label: string;
  value: string;
  note: string;
  apply?: { label: string; run: () => void };
}) {
  return (
    <section>
      <h3 className="m-0 text-copy font-semibold text-ink">{label}</h3>
      <p className="m-0 mt-1 text-stat font-semibold text-ink">{value}</p>
      <p className="m-0 mt-1">{note}</p>
      {apply ? (
        <button
          className={`${QUIET_BUTTON} mt-3`}
          onClick={apply.run}
          type="button"
        >
          {apply.label}
        </button>
      ) : null}
    </section>
  );
}

export function ControlEffectivenessGuide({
  chordRatio,
  tau,
  requiredTau,
  onApplyTau,
  onApplyChordRatio,
}: {
  /** The chord ratio this sheet currently has typed in. */
  chordRatio: number;
  /** The τ this sheet is working with, whether typed or worked out. */
  tau: number;
  /** Set where the sheet solves for the τ its sizing needs. */
  requiredTau?: number;
  onApplyTau?: (tau: number) => void;
  onApplyChordRatio?: (ratio: number) => void;
}) {
  const readOff = tauAtChordRatio(chordRatio);
  const wanted = requiredTau ?? tau;
  const ratioForWanted = chordRatioForTau(wanted);
  const using = requiredTau === undefined ? "This sheet uses" : "The sizing needs";
  const known = requiredTau === undefined ? "Entered" : "Needed";

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-lg bg-studio-canvas p-3">
        <SheetChart
          label="Effectiveness of a control surface against its share of the chord, with this design marked"
          x="Control surface chord over total chord"
          y="Effectiveness, τ"
          height={280}
          lines={[
            {
              name: "Chart",
              x: CURVE.map(([ratio]) => ratio),
              y: CURVE.map(([, value]) => value),
              main: true,
            },
            {
              name: known,
              x: [FIRST[0], LAST[0]],
              y: [tau, tau],
              marker: true,
            },
          ]}
          points={
            readOff === null
              ? []
              : [{ name: "This design", x: chordRatio, y: readOff, main: true }]
          }
        />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Reading
          label="Effectiveness at this chord"
          value={readOff === null ? "Not on the chart" : nf(readOff)}
          note={
            readOff === null
              ? `The chart runs from ${FIRST[0]} to ${LAST[0]} of the chord. This design is at ${nf(chordRatio, 2)}.`
              : `Read at ${nf(chordRatio, 2)} of the chord. ${using} ${nf(tau)}.`
          }
          apply={
            readOff === null || !onApplyTau
              ? undefined
              : {
                  label: `Use ${nf(readOff)}`,
                  run: () => onApplyTau(Number(readOff.toFixed(3))),
                }
          }
        />
        <Reading
          label="Chord for this effectiveness"
          value={
            ratioForWanted === null
              ? "Not on the chart"
              : nf(ratioForWanted, 2)
          }
          note={
            ratioForWanted === null
              ? `The chart covers ${FIRST[1]} to ${LAST[1]}. ${using} ${nf(wanted)}.`
              : `The chord that gives ${nf(wanted)}. The two should agree, because both come from one curve.`
          }
          apply={
            ratioForWanted === null || !onApplyChordRatio
              ? undefined
              : {
                  label: `Use ${nf(ratioForWanted, 2)}`,
                  run: () => onApplyChordRatio(Number(ratioForWanted.toFixed(2))),
                }
          }
        />
      </div>

      <p className="m-0 text-small text-ink-muted">
        Sadraey, <i>Aircraft Design: A Systems Engineering Approach</i>, figure
        12.12. The same curve serves the aileron, the elevator and the rudder.
      </p>
    </div>
  );
}
