import type { ReactNode } from "react";

/** Stands in for a figure whose inputs are not resolved. */
export function Unavailable({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="mx-auto max-w-[52ch] py-10 text-center text-copy text-ink-muted"
    >
      {children}
    </div>
  );
}
