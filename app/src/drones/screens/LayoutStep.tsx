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
import { StepFrame } from "../ui/StepFrame";

export function LayoutStep() {
  const { study } = useStudy();
  const { draft } = study;
  const { first, internal, limited } = referenceOptions(draft);
  const chosen = readChoice(draft, LAYOUT);
  const isVtol = readChoice(study.draft, LAUNCH) === "vtol";

  return (
    <StepFrame step="layout" title="Aircraft layout">
      {configurationConflicts(study.draft).map(({ message, step }) => (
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
      ))}
      <div className="grid gap-x-10 gap-y-7 lg:grid-cols-[minmax(0,1fr)_220px]">
        <div className="flex min-w-0 flex-col gap-7">
          {!chosen ? (
            <p className="m-0 text-value text-ink-label">
              {first ? (
                <>
                  Choose Conventional to start with {first.name} (
                  {first.span.toFixed(2)} m span).
                  {limited && " Its span is within your limit."}
                  {internal && " Check the payload clearance in the 3D view."}
                </>
              ) : (
                "No reference meets the entered dimensions. Start with a mission estimate and adjust the geometry."
              )}
              {isVtol ? " Vertical lift still requires separate sizing." : ""}
            </p>
          ) : null}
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
            className="grid grid-cols-2 gap-[14px] xl:grid-cols-4"
          />
          <ReferencePicker />
          {isVtol ? (
            <ChoiceCards
              field={LIFT}
              className="grid gap-[14px] sm:grid-cols-3"
            />
          ) : null}
          {chosen && (
            <div className="flex flex-wrap gap-3">
              <ButtonLink to={`/drones/${study.id}/design`}>
                Edit dimensions →
              </ButtonLink>
              <ButtonLink to={`/drones/${study.id}/design?view=xray`}>
                Equipment and CAD →
              </ButtonLink>
            </div>
          )}
        </div>
        <ComponentTree />
      </div>
    </StepFrame>
  );
}
