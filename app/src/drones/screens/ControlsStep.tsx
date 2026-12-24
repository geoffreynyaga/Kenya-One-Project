import { useMemo } from "react";

import { controlAnalysis, CONTROLS_FIELDS } from "../model/controls";
import { toText } from "../model/fields";
import { useStudy } from "../state/StudyProvider";
import { Notice } from "../ui/controls";
import { EntryRow } from "../ui/EntryRow";
import { StepFrame } from "../ui/StepFrame";
import { Unavailable } from "../ui/Unavailable";

export function ControlsStep() {
  const { draft } = useStudy().study;
  const result = useMemo(() => controlAnalysis(draft), [draft]);
  const ok = result.status === "ok" ? result : null;

  return (
    <StepFrame
      step="controls"
      title={
        ok
          ? `It banks 45° in ${toText(ok.timeTo45DegS, 2)} s`
          : "Controls"
      }
      alerts={
        ok && (!ok.rollTargetMet || ok.trimWithinLimits === false) ? (
          <>
            {!ok.rollTargetMet ? (
              <Notice>
                Time to bank 45° ({toText(ok.timeTo45DegS, 2)} s) exceeds the
                1.5 s target. Widen the aileron span or chord ratio.
              </Notice>
            ) : null}
            {ok.trimWithinLimits === false ? (
              <Notice>
                Cruise trim elevator deflection (
                {toText(ok.cruiseTrimDeflectionDeg ?? 0, 1)}°) exceeds ±15°.
                Review CG placement, static margin, or tail volume.
              </Notice>
            ) : null}
          </>
        ) : undefined
      }
      summary={[
        {
          label: "Steady roll rate",
          value: ok && `${Math.round(ok.steadyRollRateDegS)} °/s`,
        },
        {
          label: "Time to 45° bank",
          value: ok && `${toText(ok.timeTo45DegS, 2)} s`,
        },
        {
          label: "Static margin (launch)",
          value:
            ok && ok.staticMarginLaunchPct !== null
              ? `${toText(ok.staticMarginLaunchPct, 1)}% MAC`
              : null,
        },
        {
          label: "Cruise pitch trim",
          value:
            ok && ok.cruiseTrimDeflectionDeg !== null
              ? `${toText(ok.cruiseTrimDeflectionDeg, 1)}°`
              : null,
        },
      ]}
      rail={CONTROLS_FIELDS.map((field) => (
        <EntryRow key={field.id} field={field} />
      ))}
    >
      {ok ? (
        <div className="flex flex-col gap-7">
          <div>
            <h2 className="mb-3 mt-0 text-lead font-semibold text-ink">
              Roll, longitudinal trim, and tail volumes
            </h2>
            <dl className="m-0 grid max-w-[860px] grid-cols-2 gap-x-8 gap-y-4 text-copy sm:grid-cols-3">
              <div>
                <dt className="text-small text-ink-muted">Roll power Clδa</dt>
                <dd className="m-0 font-semibold text-ink">
                  {toText(ok.rollDerivativeClDa, 3)} /rad
                </dd>
              </div>
              <div>
                <dt className="text-small text-ink-muted">Aileron span</dt>
                <dd className="m-0 font-semibold text-ink">
                  {toText(ok.innerPct, 0)}% to {toText(ok.outerPct, 0)}% b/2
                </dd>
              </div>
              <div>
                <dt className="text-small text-ink-muted">Neutral point (VLM)</dt>
                <dd className="m-0 font-semibold text-ink">
                  {Math.round(ok.neutralPointMm)} mm aft root LE
                </dd>
              </div>
              <div>
                <dt className="text-small text-ink-muted">Launch / landing CG</dt>
                <dd className="m-0 font-semibold text-ink">
                  {ok.cgLaunchMm !== null && ok.cgLandingMm !== null
                    ? `${Math.round(ok.cgLaunchMm)} / ${Math.round(ok.cgLandingMm)} mm`
                    : "Confirm positions on Equipment"}
                </dd>
              </div>
              <div>
                <dt className="text-small text-ink-muted">Horizontal tail VH</dt>
                <dd className="m-0 font-semibold text-ink">
                  {ok.horizontalTailVolume !== null
                    ? toText(ok.horizontalTailVolume, 2)
                    : "Tailless"}
                </dd>
              </div>
              <div>
                <dt className="text-small text-ink-muted">Vertical tail VV</dt>
                <dd className="m-0 font-semibold text-ink">
                  {ok.verticalTailVolume !== null
                    ? toText(ok.verticalTailVolume, 3)
                    : "None"}
                </dd>
              </div>
            </dl>
          </div>

          {ok.notes.length ? (
            <div className="flex max-w-[720px] flex-col gap-2">
              {ok.notes.map((note) => (
                <p key={note} className="m-0 text-copy text-ink-muted">
                  {note}
                </p>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <Unavailable>
          {result.status === "blocked" ? result.message : ""}
        </Unavailable>
      )}
    </StepFrame>
  );
}
