import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import OstrichBrand from "../../components/OstrichBrand";

export function StudyHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="flex min-h-[52px] flex-none items-center justify-between gap-5 bg-ink px-6 font-mono">
      <div className="flex items-center gap-7">
        <Link
          to="/"
          className="flex items-center gap-3 text-panel no-underline"
        >
          <OstrichBrand dark />
        </Link>
        <Link
          to="/drones"
          className="text-note text-panel/70 no-underline hover:text-panel"
        >
          DRONES
        </Link>
      </div>
      <div className="flex min-w-0 items-center gap-[18px] text-meta text-ink-faint">
        {children}
      </div>
    </header>
  );
}
