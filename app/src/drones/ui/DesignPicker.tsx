import { useMemo } from "react";

import { geometryOf } from "../model/designFields";
import { designsFor, type ExistingDesign } from "../model/designs";
import { LAUNCH } from "../model/launchFields";
import { startsOf } from "../model/starts";
import { createStudy } from "../model/study";
import { planReach, PlanView } from "./PlanView";
import { Segmented } from "./Segmented";

/** The shape a study begun from `design` opens with, estimates included. */
const outlineOf = ({ name, choices }: ExistingDesign) =>
  geometryOf(startsOf(createStudy(name, choices).draft).preview);

/** Existing designs for one launch method, each drawn from above. */
export function DesignPicker({
  launch,
  onLaunch,
  selected,
  onSelect,
}: {
  launch: string;
  onLaunch: (launch: string) => void;
  selected: ExistingDesign;
  onSelect: (design: ExistingDesign) => void;
}) {
  const options = useMemo(
    () =>
      designsFor(launch).map((design) => ({
        design,
        geometry: outlineOf(design),
      })),
    [launch]
  );
  return (
    <>
      <div className="-mx-[18px]">
        <Segmented field={LAUNCH} value={launch} onChange={onLaunch} />
      </div>
      <fieldset className="m-0 mt-3 min-w-0 border-0 p-0">
        <legend className="mb-2 p-0 text-copy text-ink-body">Design</legend>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
          {options.map(({ design, geometry }) => (
            <label
              key={design.id}
              className="relative flex cursor-pointer flex-col rounded-lg bg-studio-fill p-3 has-[:checked]:bg-white has-[:checked]:ring-2 has-[:checked]:ring-ink has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink"
            >
              <input
                type="radio"
                className="sr-only"
                name="existing-design"
                value={design.id}
                checked={selected.id === design.id}
                onChange={() => onSelect(design)}
              />
              <PlanView
                geometry={geometry}
                reach={planReach(geometry)}
                label={`${design.name} from above`}
              />
              <span className="mt-2 text-copy font-medium text-ink">
                {design.name}
              </span>
              <span className="mt-0.5 text-small text-ink-muted">
                {design.figures}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="m-0 mt-4 max-w-[80ch] text-small text-ink-muted">
        {selected.note}{" "}
        {selected.source?.url ? (
          <a
            href={selected.source.url}
            target="_blank"
            rel="noreferrer"
            className="text-ink underline"
          >
            {selected.source.name}
          </a>
        ) : (
          selected.source?.name
        )}
      </p>
    </>
  );
}
