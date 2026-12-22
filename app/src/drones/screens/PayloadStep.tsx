import { toText } from "../model/fields";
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
import { EntryRow } from "../ui/EntryRow";
import { EnvelopeFigure } from "../ui/EnvelopeFigure";
import { PayloadFigure } from "../ui/PayloadFigure";
import { SheetFrame, Unavailable } from "../ui/SheetFrame";

const kg = (value: number | null) =>
  value === null ? null : `${toText(value)} kg`;

export function PayloadStep() {
  const { draft } = useStudy().study;
  const plan = payloadPlan(draft);
  const sides = envelopeMm(draft);

  let figure = (
    <Unavailable>
      Enter the payload at launch to draw what each phase carries.
    </Unavailable>
  );
  if (plan.phases.length === 0) figure = <ChooseProfile />;
  else if (plan.phases[0].massKg !== null)
    figure = <PayloadFigure plan={plan} />;

  return (
    <SheetFrame
      step="payload"
      title="Payload"
      summary={[
        { label: "Heaviest load", value: kg(plan.heaviestKg) },
        { label: "At landing", value: kg(plan.landingKg) },
      ]}
      rail={
        <>
          <EntryRow field={PAYLOAD_MASS} />
          <ChoiceRows field={PAYLOAD_EVENT} />
          {delivers(draft) ? <EntryRow field={DELIVERED_MASS} /> : null}
          {collects(draft) ? <EntryRow field={COLLECTED_MASS} /> : null}
          {plan.carriesLoad ? (
            <div className="mt-2 border-t border-rule-mid pt-2">
              {Object.values(ENVELOPE).map((field) => (
                <EntryRow key={field.id} field={field} />
              ))}
              <ChoiceRows field={MOUNT} />
            </div>
          ) : null}
        </>
      }
    >
      {plan.conflicts.map((message) => (
        <div key={message} className="mb-3">
          <Notice>{message}</Notice>
        </div>
      ))}
      {figure}
      {sides && plan.carriesLoad ? <EnvelopeFigure sidesMm={sides} /> : null}
    </SheetFrame>
  );
}
