import { configurationConflicts } from "../model/components";
import { readChoice } from "../model/fields";
import { LAUNCH } from "../model/launchFields";
import { LAYOUT, LIFT } from "../model/layoutFields";
import { ReferencePicker } from "../ui/ReferencePicker";
import { useStudy } from "../state/StudyProvider";
import { ChoiceCards } from "../ui/ChoiceCards";
import { ComponentTree } from "../ui/ComponentTree";
import { ButtonLink, Notice } from "../ui/controls";
import { LayoutDrawing } from "../ui/LayoutDrawing";
import { StepFrame } from "../ui/StepFrame";

export function LayoutStep() {
  const { study } = useStudy();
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
          <ChoiceCards
            field={LAYOUT}
            defaultsFor={(layout): Record<string, string> =>
              layout === "conventional" && !study.draft.choices.referenceAirframe
                ? { referenceAirframe: "decode1" } : {}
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
        </div>
        <ComponentTree />
      </div>
    </StepFrame>
  );
}
