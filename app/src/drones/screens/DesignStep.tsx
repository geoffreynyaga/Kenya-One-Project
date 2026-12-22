import { useMemo, useState } from "react";

import { InputSection } from "../../components/sheet/InputSection";
import { designGroups, geometryOf } from "../model/designFields";
import { readChoice, toText } from "../model/fields";
import { LAYOUT } from "../model/layoutFields";
import { problemWith } from "../model/requirements";
import { hasChanges, revisionLabel, revisionOf } from "../model/revisions";
import { useStudy } from "../state/StudyProvider";
import { ChoiceRows } from "../ui/ChoiceRows";
import { ButtonLink } from "../ui/controls";
import { DesignViews, viewShowing, type View } from "../ui/DesignViews";
import { EntryRow } from "../ui/EntryRow";
import { RevisionBar } from "../ui/RevisionBar";
import { SheetFrame, Unavailable } from "../ui/SheetFrame";

const shown = (value: number | null | undefined, decimals: number, unit = "") =>
  value === null || value === undefined
    ? null
    : `${toText(value, decimals)}${unit}`;

export function DesignStep() {
  const { study } = useStudy();
  const { draft } = study;
  const geometry = useMemo(() => geometryOf(draft), [draft]);
  const [view, setView] = useState<View>("3d");
  const parent = hasChanges(study)
    ? revisionOf(study, draft.parent)
    : undefined;
  const [closed, setClosed] = useState<string[]>([]);

  let figure = (
    <Unavailable>
      Enter the wing outline, span, chords and sweep to draw the aircraft.
    </Unavailable>
  );
  if (!readChoice(draft, LAYOUT))
    figure = (
      <Unavailable>
        <p className="m-0 mb-4">
          The layout decides which surfaces need dimensions.
        </p>
        <ButtonLink to={`/drones/${study.id}/layout`}>
          Choose a layout
        </ButtonLink>
      </Unavailable>
    );
  else if (geometry.wing) figure = (
      <>
        <RevisionBar />
        <DesignViews
          geometry={geometry}
          parent={parent && geometryOf(parent.draft)}
          view={view}
          onView={setView}
        />
        {parent ? (
          <p className="m-0 mt-2 text-center text-body text-ink-muted">
            The dashed outline is revision {revisionLabel(study, parent.id)}.
          </p>
        ) : null}
      </>
    );

  return (
    <SheetFrame
      step="design"
      title="Design"
      summary={[
        { label: "Wing area", value: shown(geometry.areaM2, 3, " m²") },
        { label: "Aspect ratio", value: shown(geometry.aspectRatio, 2) },
        { label: "Mean chord", value: shown(geometry.mac?.chord, 3, " m") },
        { label: "Wetted area", value: shown(geometry.wettedM2, 3, " m²") },
      ]}
      rail={designGroups(draft).map(({ title, fields }) => (
        <InputSection
          key={title}
          title={title.toUpperCase()}
          count={fields.length}
          unresolved={
            fields.filter((field) => problemWith(draft, field)).length
          }
          open={!closed.includes(title)}
          onToggle={(open) =>
            setClosed((current) => {
              if (open) return current.filter((item) => item !== title);
              return current.includes(title) ? current : [...current, title];
            })
          }
        >
          {fields.map((field) =>
            field.kind === "choice" ? (
              <ChoiceRows key={field.id} field={field} />
            ) : (
              <div
                key={field.id}
                onChangeCapture={() => setView(viewShowing(field.id, view))}
              >
                <EntryRow field={field} lockable />
              </div>
            )
          )}
        </InputSection>
      ))}
    >
      <div className="flex flex-col lg:sticky lg:top-[18px]">{figure}</div>
    </SheetFrame>
  );
}
