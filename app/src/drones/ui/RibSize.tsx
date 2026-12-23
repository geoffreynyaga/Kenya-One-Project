import type { HintSpec } from "../../components/sheet/Hint";
import type { Geometry } from "../model/designFields";
import type { Part } from "../model/equipment";
import { toText } from "../model/fields";
import {
  readRibs,
  RIB_GAP_BODY,
  RIB_GAP_TIP,
  RIB_MATERIAL,
  RIB_MATERIALS,
  RIB_THICKNESS,
  ribPlan,
  ribsKg,
} from "../model/ribs";
import { useStudy } from "../state/StudyProvider";
import { ChoiceRows } from "./ChoiceRows";
import { EntryRow } from "./EntryRow";
import { massLabel } from "./PartsList";
import { PanelSection } from "./StepFrame";

const HINT: HintSpec = {
  label: "Wing ribs",
  body: "Each motor arm on the wing is held between two ribs, one tight against each side. One rib stands at the body, one at the tip, and one at each break in the wing. The gaps between them are filled so that they widen from the body to the tip. A rib that would cut through a servo moves to its side. Each rib is taken as a solid plate of the full wing section with a hole for the spar, so ribs cut out to save weight are lighter. Their strength is not checked. The mass is already part of the airframe share.",
  formula: "mass = Σ (section area − spar hole) × thickness × density",
  cite: RIB_MATERIALS.map(({ label, cite }) => `${label}: ${cite}`).join(". "),
};

interface Props {
  geometry: Geometry;
  parts: Part[];
}

function Results({ geometry: { wing, body, thickness }, parts }: Props) {
  const { draft } = useStudy().study;
  const reading = readRibs(draft);
  if (reading.status === "none") return null;
  if (reading.status === "invalid")
    return <p className="m-0 text-small text-accent-dark">{reading.message}</p>;
  if (reading.status !== "ok" || !wing || !thickness)
    return (
      <p className="m-0 text-small text-ink-muted">
        Needs a confirmed rib material, gaps and thickness, and the wing.
      </p>
    );
  const { ribs } = reading;
  const plan = ribPlan(wing, body, parts, ribs);
  if (plan.status === "invalid")
    return <p className="m-0 text-small text-accent-dark">{plan.message}</p>;
  const { places } = plan;
  const gaps = places.slice(1).map((y, i) => (y - places[i]) * 1000);
  return (
    <>
      <dl className="m-0 flex flex-col gap-1.5 [&>div]:flex [&>div]:justify-between [&_dd]:m-0 [&_dd]:font-medium [&_dd]:text-ink">
        <div>
          <dt>Ribs in the whole wing</dt>
          <dd>{2 * places.length}</dd>
        </div>
        <div>
          <dt>Gap beside the body</dt>
          <dd>{toText(gaps[0], 0)} mm</dd>
        </div>
        <div>
          <dt>Gap beside the tip</dt>
          <dd>{toText(gaps[gaps.length - 1], 0)} mm</dd>
        </div>
        <div>
          <dt>Mass of the ribs</dt>
          <dd>{massLabel(ribsKg(draft, wing, thickness, places, ribs))}</dd>
        </div>
      </dl>
    </>
  );
}

/** The plates across the wing: how close, of what, and how thick. */
export function RibSize(props: Props) {
  const { draft } = useStudy().study;
  return (
    <PanelSection title="Wing ribs" hint={HINT}>
      <Results {...props} />
      <div className="-mx-[18px] mt-2">
        {readRibs(draft).status === "none" ? null : (
          <>
            <EntryRow field={RIB_GAP_BODY} />
            <EntryRow field={RIB_GAP_TIP} />
            <EntryRow field={RIB_THICKNESS} />
          </>
        )}
        <ChoiceRows field={RIB_MATERIAL} />
      </div>
    </PanelSection>
  );
}
