import type { HintSpec } from "../../components/sheet/Hint";
import type { Geometry } from "../model/designFields";
import { readNumber, toText } from "../model/fields";
import {
  LOAD_FACTOR,
  readSpar,
  SPAR_MATERIAL,
  SPAR_OUTER,
  SPAR_WALL,
  sparLoad,
  sparRoom,
} from "../model/spar";
import { useStudy } from "../state/StudyProvider";
import { ChoiceRows } from "./ChoiceRows";
import type { useCruiseLift } from "./CruiseLift";
import { EntryRow } from "./EntryRow";
import { massLabel } from "./PartsList";
import { PanelSection } from "./StepFrame";
import { StrengthUsed } from "./StrengthUsed";

const HINT: HintSpec = {
  label: "Wing spar",
  body: "The lift of the first cruise leg, spread along the wing as the lift calculation gives it and multiplied by the design load factor, bends a tube held at the centreline. The skin, the mass of the wing, twisting and joints are left out. The skin and the body both help, so a real wing bends less. The mass is already part of the airframe share.",
  formula:
    "stress = M × d ÷ (2 × I), tip = Σ F × a² × (3 × L − a) ÷ (6 × E × I)",
  cite: "Keane et al., Small Unmanned Fixed-wing Aircraft Design, section 14.2 and Table 14.1",
};

function Results({
  geometry: { wing, thickness },
  cruise: { lattice, load },
}: {
  geometry: Geometry;
  cruise: ReturnType<typeof useCruiseLift>;
}) {
  const { draft } = useStudy().study;
  const spar = readSpar(draft);
  const factor = readNumber(draft, LOAD_FACTOR);
  if (spar.status === "none") return null;
  if (spar.status === "invalid")
    return <p className="m-0 text-small text-accent-dark">{spar.message}</p>;
  if (
    spar.status === "open" ||
    factor.status !== "ok" ||
    !wing ||
    !thickness ||
    !lattice ||
    !load
  )
    return (
      <p className="m-0 text-small text-ink-muted">
        Needs a confirmed spar size, material and load factor, the wing, the
        take-off mass and the cruise speed.
      </p>
    );
  const { tube } = spar;
  const bent = sparLoad(
    tube,
    wing,
    lattice.strips,
    load.newtonsPerMetre,
    factor.value
  );
  const room = sparRoom(wing, thickness);
  const tight = room.depthMm < tube.outerMm;
  return (
    <>
      <StrengthUsed
        label={`Strength used at ${toText(factor.value, 1)} g`}
        share={bent.share}
        detail={`${toText(bent.stressMpa, 1)} MPa · ${toText(bent.momentNm, 1)} N·m at the centreline`}
      />
      <dl className="m-0 mt-3 flex flex-col gap-1.5 [&>div]:flex [&>div]:justify-between [&_dd]:m-0 [&_dd]:font-medium [&_dd]:text-ink">
        <div>
          <dt>Wing tip bends up</dt>
          <dd>{toText(bent.tipMm, 0)} mm</dd>
        </div>
        <div>
          <dt>Least depth inside the wing</dt>
          <dd className={tight ? "!text-accent-dark" : undefined}>
            {toText(room.depthMm, 1)} mm
          </dd>
        </div>
        <div>
          <dt>Mass of the spar</dt>
          <dd>{massLabel(bent.kg)}</dd>
        </div>
      </dl>
      {tight ? (
        <p className="m-0 mt-2 text-small text-accent-dark">
          The spar is too wide for the wing {toText(room.y * 1000, 0)} mm from
          the centreline.
        </p>
      ) : null}
    </>
  );
}

/** The size of the tube inside the wing, and whether it is strong enough. */
export function SparSize(props: Parameters<typeof Results>[0]) {
  const { draft } = useStudy().study;
  return (
    <PanelSection title="Wing spar" hint={HINT}>
      <Results {...props} />
      <div className="-mx-[18px] mt-2">
        {readSpar(draft).status === "none" ? null : (
          <>
            <EntryRow field={SPAR_OUTER} />
            <EntryRow field={SPAR_WALL} />
            <EntryRow field={LOAD_FACTOR} />
          </>
        )}
        <ChoiceRows field={SPAR_MATERIAL} />
      </div>
    </PanelSection>
  );
}
