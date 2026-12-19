import { useState } from "react";

import { InputSection } from "../../components/sheet/InputSection";
import type { FieldSpec } from "../model/fields";
import { problemWith } from "../model/requirements";
import { useStudy } from "../state/StudyProvider";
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
  const { draft } = useStudy().study;
  const [closed, setClosed] = useState<string[]>([]);

  return (
    <>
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
