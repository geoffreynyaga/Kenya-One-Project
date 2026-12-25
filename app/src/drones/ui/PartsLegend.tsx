import { useState } from "react";

import { Hint } from "../../components/sheet/Hint";
import type { Part } from "../model/equipment";
import { PartsList } from "./PartsList";

const HINT = {
  label: "Parts",
  body: "Drag a part on the drawing to move it. Drag anywhere else to turn the aircraft, and scroll to zoom. Parts are drawn at true scale. A dashed square is an estimated size.",
};

/** The parts list over the drawing. It starts closed on a small window. */
export function PartsLegend(props: {
  parts: Part[];
  selected: string;
  flagged: string[];
  cg: boolean;
  onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(
    () => window.matchMedia?.("(min-width: 1024px)").matches ?? true
  );
  return (
    <section
      aria-label="Parts legend"
      className="studio-panel flex max-h-full min-h-0 w-[216px] flex-col px-2.5 py-1.5 text-small"
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-h-[28px] flex-1 items-center gap-1.5 rounded text-left font-semibold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
        >
          <span aria-hidden="true" className={open ? "rotate-90" : ""}>
            ›
          </span>
          Parts
        </button>
        <Hint inputId="parts-legend" spec={HINT} />
      </div>
      {open ? (
        <div className="min-h-0 overflow-y-auto">
          <PartsList {...props} />
        </div>
      ) : null}
    </section>
  );
}
