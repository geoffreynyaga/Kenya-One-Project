import { useContext } from "react";
import { Link } from "react-router-dom";

import { EntryRow } from "../../components/sheet/EntryRow";
import { listOf } from "../../components/sheet/listOf";
import { QUIET_BUTTON } from "../../components/sheet/quietButton";
import { SheetShell } from "../../components/sheet/SheetFrame";
import { ValueRow } from "../../components/sheet/ValueRow";
import { SHEETS } from "../../navigation/sheets";
import type { Field, Section } from "./types";

/** The path of this sheet, whose own gaps need no link. */
const HERE = "aircraft-layout";

const isOptional = ({ hint }: Field) => /\boptional\b/i.test(hint);

/** Entries on this sheet that still need a value or a confirmation. */
export const openFields = ({ fields }: Section) =>
  fields.filter(
    (field) =>
      field.error ||
      field.estimate ||
      (!field.value.trim() && !isOptional(field))
  );

/** Quantities other sheets owe, listed under a link to each sheet. */
export function MissingList({ items }: { items: Section["missing"] }) {
  const { href } = useContext(SheetShell);
  const paths = [...new Set(items.map(({ path }) => path))];
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {paths.map((path) => {
        const needs = listOf([
          ...new Set(
            items.filter((item) => item.path === path).map(({ label }) => label)
          ),
        ]);
        const sheet = SHEETS.find((item) => item.path === path);
        return (
          <li key={path}>
            {path !== HERE && href ? (
              <Link
                to={href(path)}
                className="font-medium text-ink underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                {sheet?.label ?? needs}
              </Link>
            ) : (
              <span className="font-medium text-ink">This sheet</span>
            )}
            {sheet ? (
              <span className="block first-letter:uppercase">{needs}</span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** What a closed part still needs, or that it is in the drawing. */
function Status({ section }: { section: Section }) {
  const count = section.missing.length + openFields(section).length;
  if (count)
    return (
      <span className="shrink-0 rounded-md bg-attention-wash px-2 py-0.5 text-small font-medium text-ink">
        {count} to settle
      </span>
    );
  return (
    <span className="shrink-0 text-small font-normal opacity-80">
      {section.ready ? "Shown" : "Not shown"}
    </span>
  );
}

/** One part of the aircraft: a row that opens to its sizes and position. */
export function PartSection({
  section,
  open,
  onToggle,
}: {
  section: Section;
  open: boolean;
  onToggle: () => void;
}) {
  const { id, label, ready, missing, facts, notes, fields, actions } = section;
  const body = `layout-${id}-body`;
  return (
    <section data-part={id}>
      <h3 className="m-0 text-copy">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? body : undefined}
          onClick={onToggle}
          className={`flex min-h-[44px] w-full items-center justify-between gap-3 px-5 py-2 text-left font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink ${
            open ? "bg-ink text-white" : "text-ink hover:bg-studio-fill"
          }`}
        >
          <span className="min-w-0">{label}</span>{" "}
          <Status section={section} />
        </button>
      </h3>
      {open ? (
        <div id={body} className="pb-3">
          {missing.length ? (
            <div className="bg-attention-wash px-5 py-3.5">
              <p className="m-0 mb-2">
                {ready
                  ? "Drawn with estimates until you confirm:"
                  : "This part is not drawn yet. It waits for:"}
              </p>
              <MissingList items={missing} />
            </div>
          ) : null}
          {facts.length ? (
            <dl className="m-0 px-5 pt-2">
              {facts.map((fact) => (
                <ValueRow
                  key={fact.label}
                  id={`layout-${id}-fact-${fact.label.replace(/\W+/g, "-")}`}
                  label={fact.label}
                  value={fact.value}
                  hint={fact.hint ? { body: fact.hint } : undefined}
                />
              ))}
            </dl>
          ) : null}
          {fields.length ? (
            <form
              aria-label={`${label} entries`}
              onSubmit={(event) => event.preventDefault()}
              className="pt-2"
            >
              {fields.map((field) => {
                const optional = isOptional(field);
                const blank = !field.value.trim();
                return (
                  <EntryRow
                    key={field.id}
                    id={`layout-${id}-${field.id}`}
                    spec={{
                      label: field.label,
                      unit: field.unit,
                      body: field.hint,
                      cite: field.cite,
                    }}
                    value={field.value}
                    error={
                      field.error ??
                      (blank && !optional ? "Enter a value." : null)
                    }
                    estimate={field.estimate}
                    onConfirm={() => field.set(field.value)}
                    onChange={field.set}
                    onBlur={(raw) => {
                      if (!raw.trim()) field.restore?.();
                    }}
                    placeholder={optional ? "Optional" : undefined}
                  />
                );
              })}
            </form>
          ) : null}
          {actions?.length ? (
            <div className="flex flex-wrap gap-2 px-5 pt-3">
              {actions.map((action) => (
                <button
                  key={action.label}
                  type="button"
                  className={QUIET_BUTTON}
                  onClick={action.run}
                >
                  {action.label}
                </button>
              ))}
            </div>
          ) : null}
          {notes.length ? (
            <ul className="m-0 flex list-none flex-col gap-1.5 px-5 pb-1 pt-3 text-small text-ink-muted">
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
