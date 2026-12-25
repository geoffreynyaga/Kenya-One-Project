import { type HintSpec } from "../../components/sheet/Hint";
import { GRAVITY_MPS2 } from "../../domain/constants";
import { altitudeProfile } from "../model/altitudeFields";
import { geometryOf } from "../model/designFields";
import { densityKgM3 } from "../model/energy";
import type { Part } from "../model/equipment";
import { toText } from "../model/fields";
import { hoverBalance, liftsInHover, rotorArms } from "../model/hover";
import { tiltsFront } from "../model/liftSystem";
import type { Point } from "../model/mesh";
import { useStudy } from "../state/StudyProvider";
import { PanelSection } from "./StepFrame";

const HINT: HintSpec = {
  label: "Lift rotors in hover",
  body: "Each rotor carries more the closer it is to the balance point. The arm runs from the rotor axis to the edge of the wing, and the bending there is what the boom and its joint must hold. Still air, level attitude and no margin for control. The fastest air is well below the rotor, at twice its speed through the disc.",
  formula:
    "bending = thrust × arm, fastest air = 2 × √(thrust ÷ (2 × ρ × disc area))",
  cite: "Gudmundsson, General Aviation Aircraft Design, Eq. 14-54 and 14-61",
};

/** What each lift rotor carries in a hover, and the boom that holds it. */
export function HoverBalance({
  parts,
  cg,
  massKg,
}: {
  parts: Part[];
  cg: Point | null;
  massKg: number | null;
}) {
  const { draft } = useStudy().study;
  const chosen = parts.filter(liftsInHover).every(({ benchKg }) => benchKg);
  const { wing } = geometryOf(draft);
  const { elevationM } = altitudeProfile(draft);
  const reading =
    chosen && cg && massKg && elevationM !== null
      ? hoverBalance(parts, cg, massKg, densityKgM3(elevationM))
      : { status: "open" as const };
  if (!chosen || !wing || reading.status === "open")
    return (
      <PanelSection title="Lift rotors in hover" hint={HINT}>
        <p className="m-0 text-small text-ink-muted">
          Needs the lift motors,{" "}
          {tiltsFront(draft) ? "the power system, " : null}every mass, a
          confirmed layout and the height of the launch site.
        </p>
      </PanelSection>
    );
  const arms = rotorArms(parts, wing);
  const nearest = (gap: "wingGapM" | "rotorGapM") => {
    const mm = Math.min(...arms.map((arm) => arm[gap])) * 1000;
    return mm < 0 ? (
      <span className="text-accent-dark">Overlaps by {toText(-mm, 0)} mm</span>
    ) : (
      `${toText(mm, 0)} mm`
    );
  };
  if (reading.status === "infeasible" && !reading.rotors)
    return (
      <PanelSection title="Lift rotors in hover" hint={HINT}>
        <p className="m-0 text-small text-accent-dark">
          {reading.reason === "layout"
            ? "Cannot balance in hover because the lift rotors lie on one line."
            : "Cannot balance in hover because the centre of gravity lies outside the lift rotors."}
        </p>
        <dl className="m-0 mt-3 flex flex-col gap-1.5 [&>div]:flex [&>div]:justify-between [&_dd]:m-0 [&_dd]:font-medium [&_dd]:text-ink">
          <div>
            <dt>Least gap from above, blade to wing</dt>
            <dd>{nearest("wingGapM")}</dd>
          </div>
          <div>
            <dt>Least gap from above, blade to blade</dt>
            <dd>{nearest("rotorGapM")}</dd>
          </div>
        </dl>
      </PanelSection>
    );
  const rotors = reading.rotors!;
  const fastest = 2 * Math.max(...rotors.map(({ discMps }) => discMps));
  return (
    <PanelSection title="Lift rotors in hover" hint={HINT}>
      {reading.status === "infeasible" ? (
        <p className="m-0 mb-2.5 text-small text-accent-dark">
          Cannot hover within bench thrust.
        </p>
      ) : null}
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {rotors.map(({ id, thrustKg }, i) => {
          const part = parts.find((other) => other.id === id)!;
          const share = thrustKg / part.benchKg!;
          const { armM } = arms[i];
          return (
            <li key={id}>
              <div className="flex items-baseline justify-between gap-3">
                <span>{part.name}</span>
                <span className="font-medium text-ink">
                  {toText(thrustKg, 2)} kg
                </span>
              </div>
              <div className="my-1 h-1 rounded-full bg-studio-fill">
                <div
                  className={`h-1 rounded-full ${share > 1 ? "bg-accent" : "bg-ink"}`}
                  style={{
                    width: `${Math.min(100, Math.max(0, share * 100))}%`,
                  }}
                />
              </div>
              <p className="m-0 text-small text-ink-muted">
                {toText(share * 100, 0)}% of bench thrust ·{" "}
                {toText(armM * 1000, 0)} mm arm ·{" "}
                {toText(thrustKg * GRAVITY_MPS2 * armM, 1)} N·m
              </p>
            </li>
          );
        })}
      </ul>
      <dl className="m-0 mt-3 flex flex-col gap-1.5 [&>div]:flex [&>div]:justify-between [&_dd]:m-0 [&_dd]:font-medium [&_dd]:text-ink">
        <div>
          <dt>Least gap from above, blade to wing</dt>
          <dd>{nearest("wingGapM")}</dd>
        </div>
        <div>
          <dt>Least gap from above, blade to blade</dt>
          <dd>{nearest("rotorGapM")}</dd>
        </div>
        <div>
          <dt>Fastest air below the rotors</dt>
          <dd>{toText(fastest, 1)} m/s</dd>
        </div>
      </dl>
    </PanelSection>
  );
}
