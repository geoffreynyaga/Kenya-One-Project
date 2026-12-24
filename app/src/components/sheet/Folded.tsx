import type { ReactNode } from "react";

/** A long table kept shut until someone wants it. */
export function Folded({
  title,
  children,
}: {
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <details className="studio-panel overflow-clip">
      <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-2 px-5 text-[16px] font-semibold text-ink marker:content-none hover:bg-studio-fill focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">{title}</span>
        <span aria-hidden="true" className="text-copy font-normal text-ink-muted">
          Show or hide
        </span>
      </summary>
      {children}
    </details>
  );
}
