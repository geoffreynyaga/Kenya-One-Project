import { CHOICE_OPTION, CHOICE_TRACK } from "../../components/choiceOption";
import { clearChoice, isLocked, toText, writeChoices } from "../model/fields";
import {
  collects,
  COLLECTED_MASS,
  DELIVERED_MASS,
  delivers,
  ENVELOPE,
  envelopeMm,
  MOUNT,
  PAYLOAD_EVENT,
  PAYLOAD_MASS,
  payloadPlan,
} from "../model/payloadFields";
import { useStudy } from "../state/StudyProvider";
import { ChoiceRows } from "../ui/ChoiceRows";
import { ChooseProfile } from "../ui/ChooseProfile";
import { Notice } from "../ui/controls";
import { FigureNote } from "../ui/DragPart";
import { EntryRow } from "../ui/EntryRow";
import { EnvelopeFigure } from "../ui/EnvelopeFigure";
import { PayloadFigure } from "../ui/PayloadFigure";
import { StepFrame } from "../ui/StepFrame";
import { Unavailable } from "../ui/Unavailable";

const kg = (value: number | null) =>
  value === null ? null : `${toText(value)} kg`;

export function PayloadStep() {
  const { study, starts, update } = useStudy();
  const { draft } = study;
  const { preview } = starts;
  const plan = payloadPlan(draft);
  const drawn = payloadPlan(preview);
  const sides = envelopeMm(preview);
  const noPayload = !plan.carriesLoad;
  const locked =
    isLocked(draft, PAYLOAD_MASS.id) || isLocked(draft, PAYLOAD_EVENT.id);

  const setCarriesPayload = (carries: boolean) =>
    update((current) => {
      if (!carries) {
        let next = clearChoice(current.draft, DELIVERED_MASS.id);
        next = clearChoice(next, COLLECTED_MASS.id);
        return {
          ...current,
          draft: writeChoices(next, {
            [PAYLOAD_MASS.id]: "0",
            [PAYLOAD_EVENT.id]: "retain",
          }),
        };
      }
      const next = clearChoice(current.draft, PAYLOAD_MASS.id);
      return { ...current, draft: next };
    });

  let figure = (
    <Unavailable>
      Enter the payload at launch to draw what each phase carries.
    </Unavailable>
  );
  if (noPayload) {
    figure = (
      <Unavailable>
        This aircraft carries no payload. Switch to Carries a payload to add a
        load.
      </Unavailable>
    );
  } else if (drawn.phases.length === 0) figure = <ChooseProfile />;
  else if (drawn.phases[0].massKg !== null)
    figure = (
      <>
        <PayloadFigure
          plan={drawn}
          onLaunchMass={(mass) =>
            update((current) => ({
              ...current,
              draft: writeChoices(current.draft, {
                [PAYLOAD_MASS.id]: toText(mass),
              }),
            }))
          }
        />
        <FigureNote provisional={plan.phases.some(({ massKg }) => massKg === null)}>
          Drag the dot to set the payload at launch.
        </FigureNote>
      </>
    );

  return (
    <StepFrame
      step="payload"
      title="Payload"
      alerts={
        plan.conflicts.length
          ? plan.conflicts.map((message) => (
              <Notice key={message}>{message}</Notice>
            ))
          : null
      }
      summary={
        noPayload
          ? [{ label: "Payload", value: "None" }]
          : [
              { label: "Heaviest load", value: kg(plan.heaviestKg) },
              { label: "At landing", value: kg(plan.landingKg) },
            ]
      }
      rail={
        <>
          <div className="px-5 py-2.5">
            <div
              role="group"
              aria-label="Payload"
              className={`grid grid-cols-2 gap-0.5 rounded-md p-0.5 ${CHOICE_TRACK}`}
            >
              <button
                type="button"
                disabled={locked}
                aria-pressed={!noPayload}
                onClick={() => setCarriesPayload(true)}
                className={`min-h-[32px] rounded px-2 py-1 text-small focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60 ${CHOICE_OPTION}`}
              >
                Carries a payload
              </button>
              <button
                type="button"
                disabled={locked}
                aria-pressed={noPayload}
                onClick={() => setCarriesPayload(false)}
                className={`min-h-[32px] rounded px-2 py-1 text-small focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60 ${CHOICE_OPTION}`}
              >
                No payload
              </button>
            </div>
          </div>
          {noPayload ? null : (
            <>
              <EntryRow field={PAYLOAD_MASS} />
              <ChoiceRows field={PAYLOAD_EVENT} />
              {delivers(preview) ? <EntryRow field={DELIVERED_MASS} /> : null}
              {collects(preview) ? <EntryRow field={COLLECTED_MASS} /> : null}
              {drawn.carriesLoad ? (
                <div className="mt-2 border-t border-studio-fill pt-2">
                  {Object.values(ENVELOPE).map((field) => (
                    <EntryRow key={field.id} field={field} />
                  ))}
                  <ChoiceRows field={MOUNT} />
                </div>
              ) : null}
            </>
          )}
        </>
      }
    >
      {figure}
      {!noPayload && sides && drawn.carriesLoad ? (
        <>
          <EnvelopeFigure sidesMm={sides} />
          <FigureNote provisional={envelopeMm(draft) === null} />
        </>
      ) : null}
    </StepFrame>
  );
}
