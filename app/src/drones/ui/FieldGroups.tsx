import { useState } from "react";

import { InputSection } from "../../components/sheet/InputSection";
import {
  readText,
  writeStarts,
  type FieldSpec,
  type NumberField,
} from "../model/fields";
import { problemWith } from "../model/requirements";
import { useStudy } from "../state/StudyProvider";
import { Button } from "./controls";
import { ChoiceRows } from "./ChoiceRows";
import { EntryRow } from "./EntryRow";

/** Entry rows in collapsible groups, one group per part of the subject. */
export function FieldGroups({
  groups,
  onEdit,
}: {
  groups: { title: string; fields: FieldSpec[] }[];
  /** Called with the field's ID as it is edited. */
  onEdit?: (id: string) => void;
}) {
  const { study, update } = useStudy();
  const { draft } = study;
  const [closed, setClosed] = useState<string[]>([]);
  const blanks = groups
    .flatMap(({ fields }) => fields)
    .filter(
      (field): field is NumberField =>
        field.kind === "number" &&
        field.start !== undefined &&
        readText(draft.choices[field.id] ?? "", field.schema).status ===
          "missing"
    );

  return (
    <>
      {blanks.length ? (
        <div className="px-[18px] py-3">
          <Button
            className="w-full"
            onClick={() =>
              update((current) => ({
                ...current,
                draft: writeStarts(current.draft, blanks),
              }))
            }
          >
            Fill in published values
          </Button>
        </div>
      ) : null}
      {groups.map(({ title, fields }) => (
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
                onChangeCapture={() => onEdit?.(field.id)}
              >
                <EntryRow field={field} lockable={field.step === "design"} />
              </div>
            )
          )}
        </InputSection>
      ))}
    </>
  );
}
