import { configurationConflicts } from "../model/components";
import { isLocked, readChoice } from "../model/fields";
import { LAUNCH } from "../model/launchFields";
import { LAYOUT, LIFT } from "../model/layoutFields";
import { referenceOptions } from "../model/onboarding";
import { ReferencePicker } from "../ui/ReferencePicker";
import { useStudy } from "../state/StudyProvider";
import { ChoiceCards } from "../ui/ChoiceCards";
import { ComponentTree } from "../ui/ComponentTree";
import { ButtonLink, Notice } from "../ui/controls";
import { LayoutDrawing } from "../ui/LayoutDrawing";
import { PanelSection, StepFrame } from "../ui/StepFrame";

export function LayoutStep() {
  const { study } = useStudy();
  const { draft } = study;
  const { first, internal, limited } = referenceOptions(draft);
  const chosen = readChoice(draft, LAYOUT);
  const isVtol = readChoice(draft, LAUNCH) === "vtol";

  const conflicts = configurationConflicts(draft);

  return (
    <StepFrame
      step="layout"
      title="Aircraft layout"
      alerts={
        conflicts.length
          ? conflicts.map(({ message, step }) => (
              <Notice
                key={message}
                actions={
                  <ButtonLink to={`/drones/${study.id}/${step}`}>
                    Change landing
                  </ButtonLink>
                }
              >
                {message}
              </Notice>
            ))
          : null
      }
      rail={chosen === "conventional" ? <ReferencePicker /> : null}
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
        defaultsFor={(layout): Record<string, string> =>
          layout === "conventional" &&
          draft.choices.referenceAirframe === undefined &&
          !isLocked(draft, "referenceAirframe")
            ? { referenceAirframe: first?.id ?? "mission" }
            : {}
        }
        drawing={(layout) => <LayoutDrawing layout={layout} />}
        className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3"
      />
      {isVtol ? (
        <ChoiceCards
          field={LIFT}
          className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3"
        />
      ) : null}
      {!chosen ? (
        <p className="m-0 max-w-[80ch] text-ink-muted">
          {first ? (
            <>
              Choose Conventional to start with {first.name} (
              {first.span.toFixed(2)} m span).
              {limited && " Its span is within your limit."}
              {internal && " Check the payload clearance on Equipment."}
            </>
          ) : (
            "No reference meets the entered dimensions. Start with a mission estimate and adjust the geometry."
          )}
          {isVtol ? " Vertical lift still requires separate sizing." : ""}
        </p>
      ) : null}
    </StepFrame>
  );
}
