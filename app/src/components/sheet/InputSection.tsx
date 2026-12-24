import type { ReactNode } from "react";

const PILL = "rounded-[10px] px-2 text-small font-semibold";

/**
 * A band of entries that folds away. Folded, it says how many of its rows need
 * attention, so nobody has to open every band to find them.
 */
export function InputSection({
  title,
  open,
  onToggle,
  unresolved = 0,
  provisional = 0,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: (open: boolean) => void;
  /** Rows inside that cannot be used as they stand. */
  unresolved?: number;
  /** Rows inside that are still estimates. */
  provisional?: number;
  children: ReactNode;
}) {
  return (
    <details
      className="border-t border-studio-fill first:border-t-0"
      onToggle={(event) => onToggle(event.currentTarget.open)}
      open={open}
    >
      <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 px-5 text-copy font-semibold text-ink marker:content-none hover:bg-studio-fill focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden">
        {title}
        <span className="flex shrink-0 items-center gap-2">
          {!open && unresolved > 0 ? (
            <span className={`${PILL} bg-accent-wash text-accent-dark`}>
              {unresolved} to fix
            </span>
          ) : null}
          {!open && provisional > 0 ? (
            <span className={`${PILL} bg-attention-wash text-ink`}>
              {provisional} to confirm
            </span>
          ) : null}
          <svg
            aria-hidden="true"
            className={`text-ink-muted motion-safe:transition-transform motion-safe:duration-150 ${
              open ? "rotate-180" : ""
            }`}
            fill="none"
            height="10"
            viewBox="0 0 10 10"
            width="10"
          >
            <path d="M1.5 3.5 5 7 8.5 3.5" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </span>
      </summary>
      <div className="pb-2">{children}</div>
    </details>
  );
}
