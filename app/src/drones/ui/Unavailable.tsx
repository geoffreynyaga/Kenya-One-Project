import type { ReactNode } from "react";

/** Stands in for a figure whose inputs are not resolved. */
export function Unavailable({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="max-w-[60ch] text-[16px] text-ink-body">
      {children}
    </div>
  );
}
