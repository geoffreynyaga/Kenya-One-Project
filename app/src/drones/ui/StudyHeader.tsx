import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import mark from "../../../../brand/ostrich-header.svg?inline";

/** The way back to every project and study, beside what is open now. */
export function StudyHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="flex gap-2">
      <Link
        to="/"
        aria-label="All projects"
        className="studio-panel grid h-11 w-11 shrink-0 place-items-center hover:bg-studio-fill focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
      >
        <span
          aria-hidden="true"
          className="h-8 w-8 bg-ink"
          style={{ mask: `url("${mark}") center / contain no-repeat` }}
        />
      </Link>
      {children}
    </header>
  );
}
