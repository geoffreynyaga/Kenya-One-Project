import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** The element in the bottom bar that holds the current step's view options. */
export const ViewBarSlot = createContext<HTMLElement | null>(null);

/** Puts a drawing's own controls in the bar at the bottom of the window. */
export function ViewBar({ children }: { children: ReactNode }) {
  const slot = useContext(ViewBarSlot);
  return slot ? createPortal(children, slot) : null;
}

export { ViewChoice, ViewToggles } from "../../components/scene/ViewControls";
