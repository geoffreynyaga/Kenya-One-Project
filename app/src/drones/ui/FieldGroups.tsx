import { useState } from "react";

import type { FieldSpec } from "../model/fields";
import { problemWith } from "../model/requirements";
import { useStudy } from "../state/StudyProvider";
import { ChoiceRows } from "./ChoiceRows";
import { EntryRow } from "./EntryRow";

const LOCKABLE = ["design", "fuselage"];

/**
 * Entry rows in collapsible groups, one group per part of the subject. A closed
 * group says how many rows it hides and how many of those need attention.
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
        const unresolved = fields.filter((field) =>
          problemWith(draft, field)
        ).length;
        return (
          <details
            key={title}
            open={open}
            className="border-t border-rule-hair py-1 first:border-t-0"
            onToggle={(event) => {
              const shown = event.currentTarget.open;
              setClosed((current) => {
                const others = current.filter((item) => item !== title);
                return shown ? others : [...others, title];
              });
            }}
          >
            <summary className="flex cursor-pointer list-none items-center justify-between px-[18px] py-2 font-semibold text-ink marker:content-none hover:underline">
              {title}
              {open ? null : (
                <span className="text-small font-normal text-ink-muted">
                  {unresolved ? (
                    <span className="mr-2 text-accent-dark">
                      {unresolved} to fix
                    </span>
                  ) : null}
                  {fields.length}
                </span>
              )}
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
