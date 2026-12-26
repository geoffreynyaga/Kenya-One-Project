import { loadSmall } from "../../packages/neuralfoil/src/neuralfoil";
import modelUrl from "../../packages/neuralfoil/small-0.4.3.bin?url&inline";
import type { SectionAnalysis, SectionPoint } from "../api/neuralfoil";
import { nacaSection } from "../domain/naca";

// Vite inlines the model in this lazy chunk for both Tauri and the web.
// The module cache shares the weights. Each sweep fits the geometry once.
const binary = atob(modelUrl.slice(modelUrl.indexOf(",") + 1));
const forSection = loadSmall(
  Uint8Array.from(binary, (char) => char.charCodeAt(0)).buffer
);

export function evaluateSection(input: SectionAnalysis): SectionPoint[] {
  const { designation, alphaDeg, endDeg, reynolds, mach, nCrit } = input;
  const predict = forSection(nacaSection(designation).coordinates);
  const intervals = 40;
  const angles =
    endDeg === undefined
      ? [alphaDeg]
      : Array.from({ length: intervals + 1 }, (_, i) =>
          i === intervals
            ? endDeg
            : alphaDeg + ((endDeg - alphaDeg) * i) / intervals
        );
  // A trip at the trailing edge allows natural transition over both surfaces.
  return angles.map((angle) => ({
    alphaDeg: angle,
    ...predict({
      alphaDeg: angle,
      reynolds,
      mach,
      nCrit,
      xtrUpper: 1,
      xtrLower: 1,
    }),
  }));
}
