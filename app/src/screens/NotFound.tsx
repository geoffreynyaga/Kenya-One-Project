import { Link } from "react-router-dom";

import { PAGE_BUTTON } from "../components/pageButton";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-[1144px] px-4 py-12 text-[16px] leading-[1.5] text-ink sm:px-8">
      <h1 className="m-0 text-[44px] font-semibold leading-[1.05] tracking-[-0.03em]">
        Page not found
      </h1>
      <p className="m-0 max-w-[460px] py-5 text-[18px] text-ink-body">
        This page does not exist. Open your projects, or start in the drone
        workspace.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link to="/projects" className={PAGE_BUTTON.ink}>
          Projects
        </Link>
        <Link to="/drones" className={PAGE_BUTTON.quiet}>
          Drone studies
        </Link>
      </div>
    </main>
  );
}
