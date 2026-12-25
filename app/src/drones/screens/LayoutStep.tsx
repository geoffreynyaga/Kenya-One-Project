import { configurationConflicts } from "../model/components";
import { readChoice } from "../model/fields";
import { LAUNCH } from "../model/launchFields";
import { LAYOUT, LIFT, LIFT_LAYOUT } from "../model/layoutFields";
import { hasLiftRotors, squaresLift, tiltsFront } from "../model/liftSystem";
import { useStudy } from "../state/StudyProvider";
import { ChoiceCards } from "../ui/ChoiceCards";
import { ComponentTree } from "../ui/ComponentTree";
import { ButtonLink, Notice } from "../ui/controls";
import { LayoutDrawing } from "../ui/LayoutDrawing";
import { MotorDrawing } from "../ui/MotorDrawing";
import { PanelSection, StepFrame } from "../ui/StepFrame";

export function LayoutStep() {
  const { study } = useStudy();
  const { draft } = study;
  const chosen = readChoice(draft, LAYOUT);
  const isVtol = readChoice(draft, LAUNCH) === "vtol";

  const conflicts = configurationConflicts(draft);

  return (
    <StepFrame
      step="layout"
      title="Layout"
      alerts={
        conflicts.length
          ? conflicts.map(({ message, step }) => (
              <Notice
                key={message}
                actions={
                  <ButtonLink to={`/drones/${study.id}/${step}`}>
                    {step === "equipment"
                      ? "Change cruise power"
                      : "Change landing"}
                  </ButtonLink>
                }
              >
                {message}
              </Notice>
            ))
          : null
      }
      after={
        <>
          <PanelSection title="Parts">
            <ComponentTree />
          </PanelSection>
          {chosen ? (
            <PanelSection>
              <div className="flex flex-col gap-2">
                <ButtonLink to={`/drones/${study.id}/design`}>
                  Edit dimensions →
                </ButtonLink>
                <ButtonLink to={`/drones/${study.id}/equipment`}>
                  Place equipment →
                </ButtonLink>
              </div>
            </PanelSection>
          ) : null}
        </>
      }
    >
      <ChoiceCards
        field={LAYOUT}
        drawing={(layout) => <LayoutDrawing layout={layout} />}
        className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3"
      />
      {isVtol ? (
        <ChoiceCards
          field={LIFT}
          drawing={(lift) => (
            <div className="mb-3 px-8">
              <MotorDrawing
                layout={chosen ?? "conventional"}
                drives={lift === "separate" ? 1 : 2}
                lift={lift === "tail-sitter" ? null : (lift as "separate" | "tilt")}
                square={squaresLift(draft)}
              />
            </div>
          )}
          className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3"
        />
      ) : null}
      {hasLiftRotors(draft) ? (
        <ChoiceCards
          field={LIFT_LAYOUT}
          drawing={(value) => (
            <div className="mb-3 px-8">
              <MotorDrawing
                layout={chosen ?? "conventional"}
                drives={1}
                lift={tiltsFront(draft) ? "tilt" : "separate"}
                square={value === "x"}
                framed
              />
            </div>
          )}
          className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3"
        />
      ) : null}
      {!chosen ? (
        <p className="m-0 max-w-[80ch] text-ink-muted">
          The dimensions are worked out from the mission after you choose.
        </p>
      ) : null}
    </StepFrame>
  );
}
