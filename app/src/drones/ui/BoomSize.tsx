import type { HintSpec } from "../../components/sheet/Hint";
import {
  BOOM_MATERIAL,
  BOOM_OUTER,
  BOOM_WALL,
  boomLoad,
  readBoom,
} from "../model/boom";
import { geometryOf } from "../model/designFields";
import type { Part } from "../model/equipment";
import { toText } from "../model/fields";
import { rotorArms } from "../model/hover";
import { selectedLift } from "../model/liftSystem";
import { useStudy } from "../state/StudyProvider";
import { ChoiceRows } from "./ChoiceRows";
import { EntryRow } from "./EntryRow";
import { massLabel } from "./PartsList";
import { PanelSection } from "./StepFrame";

const HINT: HintSpec = {
  label: "Lift motor booms",
  body: "One tube on each side carries a front and a rear lift motor. The load is one motor at its full bench thrust, on the longest arm, with the tube held at the edge of the wing. Landing loads, twisting and the clamps are not included. The mass is already part of the airframe share.",
  formula:
    "stress = M × d ÷ (2 × I), droop = F × arm³ ÷ (3 × E × I), I = π × (d⁴ − inside⁴) ÷ 64",
  cite: "Keane et al., Small Unmanned Fixed-wing Aircraft Design, section 14.2",
};

function Results({ parts }: { parts: Part[] }) {
  const { draft } = useStudy().study;
  const boom = readBoom(draft);
  const system = selectedLift(draft);
  const { wing } = geometryOf(draft);
  if (boom.status === "invalid")
    return <p className="m-0 text-small text-accent-dark">{boom.message}</p>;
  if (
    boom.status === "open" ||
    !system ||
    !wing ||
    parts.some(
      ({ kind, provisional, invalid }) =>
        kind === "lift" && (provisional || invalid)
    )
  )
    return (
      <p className="m-0 text-small text-ink-muted">
        Needs a confirmed boom size and material, the lift motors and their
        positions, and the wing.
      </p>
    );
  const load = boomLoad(boom.tube, system, rotorArms(parts, wing), parts);
  const over = load.share > 1;
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <span>Strength used at full thrust</span>
        <span
          className={`font-medium ${over ? "text-accent-dark" : "text-ink"}`}
        >
          {toText(load.share * 100, 1)}%
        </span>
      </div>
      <div className="my-1 h-1 rounded-full bg-studio-fill">
        <div
          className={`h-1 rounded-full ${over ? "bg-accent" : "bg-ink"}`}
          style={{ width: `${Math.min(100, load.share * 100)}%` }}
        />
      </div>
      <p className="m-0 text-small text-ink-muted">
        {toText(load.stressMpa, 1)} MPa · {toText(load.momentNm, 1)} N·m on a{" "}
        {toText(load.armM * 1000, 0)} mm arm
      </p>
      <dl className="m-0 mt-3 flex flex-col gap-1.5 [&>div]:flex [&>div]:justify-between [&_dd]:m-0 [&_dd]:font-medium [&_dd]:text-ink">
        <div>
          <dt>Motor moves</dt>
          <dd>{toText(load.movesMm, 2)} mm</dd>
        </div>
        <div>
          <dt>Motor tilts</dt>
          <dd>{toText(load.tiltsDeg, 2)}°</dd>
        </div>
        <div>
          <dt>Mass of both booms</dt>
          <dd>{massLabel(load.kg)}</dd>
        </div>
      </dl>
    </>
  );
}

/** The size of the tubes that carry the lift motors, and whether it is enough. */
export function BoomSize({ parts }: { parts: Part[] }) {
  return (
    <PanelSection title="Lift motor booms" hint={HINT}>
      <Results parts={parts} />
      <div className="-mx-[18px] mt-2">
        <EntryRow field={BOOM_OUTER} />
        <EntryRow field={BOOM_WALL} />
        <ChoiceRows field={BOOM_MATERIAL} />
      </div>
    </PanelSection>
  );
}
