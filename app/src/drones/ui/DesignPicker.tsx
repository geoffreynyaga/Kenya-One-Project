import { useMemo, type ReactNode } from "react";

import { geometryOf, type Geometry } from "../model/designFields";
import { designsFor, type ExistingDesign } from "../model/designs";
import { equipment, type Part } from "../model/equipment";
import type { ChoiceField } from "../model/fields";
import { LAUNCH } from "../model/launchFields";
import { LAYOUT, LIFT, MATERIAL_ID } from "../model/layoutFields";
import { startsOf } from "../model/starts";
import { createStudy } from "../model/study";
import { MaterialTag } from "./MaterialTag";
import { planReach, PlanView } from "./PlanView";
import { Segmented } from "./Segmented";

interface Sketch {
  geometry: Geometry;
  drives: Part[];
}

/**
 * The shape a study begun from `design` opens with, estimates included. Motors
 * are drawn only where the design places them.
 */
function sketchOf({ name, choices }: ExistingDesign): Sketch {
  const { draft } = createStudy(name, choices);
  const geometry = geometryOf(startsOf(draft).preview);
  const drives = equipment(draft, geometry, null).filter(
    ({ propDiameterMm, provisional }) => propDiameterMm && !provisional
  );
  return { geometry, drives };
}

/** Existing designs for one launch method, each shown by its photo or drawn from above. */
export function DesignPicker({
  launch,
  onLaunch,
  selected,
  onSelect,
  action,
}: {
  launch: string;
  onLaunch: (launch: string) => void;
  selected: ExistingDesign;
  onSelect: (design: ExistingDesign) => void;
  /** Shown under the review of the selected design. */
  action: ReactNode;
}) {
  const options = useMemo(
    () =>
      designsFor(launch).map((design) => ({
        design,
        sketch: design.photo ? null : sketchOf(design),
      })),
    [launch]
  );
  return (
    <>
      <div className="-mx-[18px]">
        <Segmented field={LAUNCH} value={launch} onChange={onLaunch} />
      </div>
      <div className="mt-3 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className="mb-2 p-0 text-copy text-ink-body">Design</legend>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
            {options.map(({ design, sketch }) => (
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
                {sketch ? (
                  <PlanView
                    {...sketch}
                    reach={planReach(sketch.geometry, sketch.drives)}
                    label={`${design.name} from above`}
                  />
                ) : (
                  <img
                    src={design.photo}
                    alt=""
                    loading="lazy"
                    className="block aspect-[4/3] w-full object-contain mix-blend-multiply"
                  />
                )}
                <span className="mt-2 text-copy font-medium text-ink">
                  {design.name}
                </span>
                <span className="mt-0.5 text-small text-ink-muted">
                  {design.figures}
                </span>
                {design.choices[MATERIAL_ID] ? (
                  <span className="mt-auto pt-2">
                    <MaterialTag material={design.choices[MATERIAL_ID]} />
                  </span>
                ) : null}
              </label>
            ))}
          </div>
        </fieldset>
        <DesignReview
          design={selected}
          sketch={
            options.find(({ design }) => design.id === selected.id)?.sketch
          }
          action={action}
        />
      </div>
    </>
  );
}

const optionLabel = (field: ChoiceField, value: string | undefined) =>
  field.options.find((option) => option.value === value)?.label;

/** The selected design at a larger size, with its figures and source. */
function DesignReview({
  design,
  sketch,
  action,
}: {
  design: ExistingDesign;
  sketch: Sketch | null | undefined;
  action: ReactNode;
}) {
  const rows = [
    ...[LAUNCH, LAYOUT, LIFT].flatMap((field) => {
      const value = optionLabel(field, design.choices[field.id]);
      return value ? [{ label: field.label, value }] : [];
    }),
    ...(design.facts ?? []),
    ...(design.choices[MATERIAL_ID]
      ? [
          {
            label: "Material",
            value: <MaterialTag material={design.choices[MATERIAL_ID]} />,
          },
        ]
      : []),
  ];
  return (
    <aside
      aria-label={`${design.name} review`}
      className="flex flex-col gap-3 lg:sticky lg:top-4"
    >
      {design.photo ? (
        <img
          src={design.photo}
          alt=""
          className="block aspect-[4/3] w-full object-contain mix-blend-multiply"
        />
      ) : (
        sketch && (
          <PlanView
            {...sketch}
            reach={planReach(sketch.geometry, sketch.drives)}
            label={`${design.name} from above`}
          />
        )
      )}
      <h2 className="m-0 text-lead font-semibold text-ink">{design.name}</h2>
      <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-small">
        {rows.map(({ label, value }) => (
          <div key={label} className="contents">
            <dt className="text-ink-muted">{label}</dt>
            <dd className="m-0 text-right text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="m-0 text-small text-ink-muted">
        {design.note}{" "}
        {design.source?.url ? (
          <a
            href={design.source.url}
            target="_blank"
            rel="noreferrer"
            className="text-ink underline"
          >
            {design.source.name}
          </a>
        ) : (
          design.source?.name
        )}
      </p>
      {action}
    </aside>
  );
}
