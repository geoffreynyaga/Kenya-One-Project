import { Hint } from "../../components/sheet/Hint";
import { BODY, ROOT_CHORD, TIP_CHORD, THICKNESS } from "../model/designFields";
import { readNumber, toText, type NumberField } from "../model/fields";
import { useStudy } from "../state/StudyProvider";

/** Match the millimetre datum used by the equipment editor and STEP file.
 * Only confirmed entries can yield a measured depth, even during preview. */
export function AirframeDimensions({ hasBody }: { hasBody: boolean }) {
  const {
    study: { draft },
  } = useStudy();
  const read = (field: NumberField) => {
    const result = readNumber(draft, field);
    return result.status === "ok" ? result.value : null;
  };
  const ratio = read(THICKNESS);
  const mm = (field: NumberField, factor: number | null = 1) => {
    const metres = read(field);
    return metres === null || factor === null
      ? "—"
      : toText(metres * factor * 1000, 2);
  };
  const depth = ratio === null ? null : ratio / 100;
  return (
    <div className="mb-3 flex flex-wrap gap-x-6 gap-y-2 text-body text-ink-label">
      {hasBody && (
        <span>
          Fuselage L × W × H{" "}
          <span className="font-mono text-ink">
            {[BODY.length, BODY.width, BODY.height]
              .map((field) => mm(field))
              .join(" × ")}{" "}
            mm
          </span>
        </span>
      )}
      <span className="flex items-center gap-2">
        Wing thickness
        <span className="font-mono text-ink">
          Root {mm(ROOT_CHORD, depth)} mm · Tip {mm(TIP_CHORD, depth)} mm
        </span>
        <Hint
          inputId="wing-depth"
          spec={{
            label: "Wing thickness",
            body: "Maximum outside depth at each chord. Section thickness applies to all lifting surfaces. Skin and spars reduce the space inside.",
            formula: "Chord [m] × section thickness [%] × 10 = depth [mm]",
            cite: "NACA Report 460, thickness-to-chord ratio",
          }}
        />
      </span>
    </div>
  );
}
