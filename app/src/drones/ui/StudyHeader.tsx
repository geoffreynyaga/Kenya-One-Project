import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import OstrichBrand from "../../components/OstrichBrand";

/** The way back to every project and study, beside what is open now. */
export function StudyHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="flex gap-2">
      <Link
        to="/projects"
        aria-label="All projects"
        className="studio-panel grid h-[46px] w-[46px] shrink-0 place-items-center hover:bg-studio-fill focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
      >
        <OstrichBrand markOnly />
      </Link>
      {children}
    </header>
  );
}
