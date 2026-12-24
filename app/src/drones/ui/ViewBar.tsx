import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** The element in the bottom bar that holds the current step's view options. */
export const ViewBarSlot = createContext<HTMLElement | null>(null);

/** Puts a drawing's own controls in the bar at the bottom of the window. */
export function ViewBar({ children }: { children: ReactNode }) {
  const slot = useContext(ViewBarSlot);
  return slot ? createPortal(children, slot) : null;
}

const BUTTON =
  "min-h-[36px] whitespace-nowrap rounded-md px-[13px] hover:bg-studio-fill focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:text-ink-muted";

/** Options of which exactly one is in force. */
export function ViewChoice<Id extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: Id; label: string; disabled?: boolean }[];
  value: Id;
  onChange: (id: Id) => void;
}) {
  return (
    <div role="group" aria-label={label} className="studio-panel flex gap-0.5 p-1">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          disabled={option.disabled}
          onClick={() => onChange(option.id)}
          className={`${BUTTON} aria-pressed:bg-ink aria-pressed:font-medium aria-pressed:text-white`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Options that are each on or off. */
export function ViewToggles<Id extends string>({
  label,
  options,
  onChange,
}: {
  label: string;
  options: { id: Id; label: string; on: boolean }[];
  onChange: (id: Id, on: boolean) => void;
}) {
  return (
    <div role="group" aria-label={label} className="studio-panel flex gap-0.5 p-1">
      {options.map(({ id, label: name, on }) => (
        <button
          key={id}
          type="button"
          aria-pressed={on}
          onClick={() => onChange(id, !on)}
          className={`${BUTTON} text-ink-muted aria-pressed:bg-studio-fill aria-pressed:text-ink`}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
