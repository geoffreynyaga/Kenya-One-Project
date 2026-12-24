import { useState } from "react";

import type { FieldSpec } from "../model/fields";
import { problemWith } from "../model/requirements";
import { useStudy } from "../state/StudyProvider";
import { ChoiceRows } from "./ChoiceRows";
import { EntryRow } from "./EntryRow";

const LOCKABLE = ["design", "fuselage"];

/**
 * Entry rows in collapsible groups, one group per part of the subject. A closed
 * group says how many of its rows need attention.
 */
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
      {groups.map(({ title, fields }) => {
        const open = !closed.includes(title);
        const waiting = fields.filter((field) =>
          problemWith(draft, field)
        ).length;
        return (
          <details
            key={title}
            open={open}
            className="border-t border-studio-fill py-2 first:border-t-0"
            onToggle={(event) => {
              const shown = event.currentTarget.open;
              setClosed((current) => {
                const others = current.filter((item) => item !== title);
                return shown ? others : [...others, title];
              });
            }}
          >
            <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-2 text-[16px] font-semibold text-ink marker:content-none hover:underline">
              {title}
              {!open && waiting ? (
                <span className="text-small font-normal text-attention-line">
                  {waiting} to settle
                </span>
              ) : null}
            </summary>
            {fields.map((field) => {
              if (field.kind === "sections") return null;
              return field.kind === "choice" ? (
                <ChoiceRows key={field.id} field={field} />
              ) : (
                <div key={field.id} onChangeCapture={() => onEdit?.(field.id)}>
                  <EntryRow field={field} lockable={LOCKABLE.includes(field.step)} />
                </div>
              );
            })}
          </details>
        );
      })}
    </>
  );
}
