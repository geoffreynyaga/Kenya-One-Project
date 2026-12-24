/*
 * File: app/src/navigation/GlobalBar.tsx
 * Project: Ostrich
 * -----
 * MIT License
 *
 * Copyright (c) 2020 KENYA ONE PROJECT
 */

import { Link, NavLink, useLocation } from "react-router-dom";

import OstrichBrand from "../components/OstrichBrand";

/** The bar across every page outside a workspace, which has its own header. */
export default function GlobalBar() {
  const { pathname } = useLocation();
  const inWorkspace =
    pathname.startsWith("/drones/") ||
    (pathname.startsWith("/projects/") && pathname !== "/projects/create");
  if (inWorkspace) return null;

  const link =
    "py-1.5 text-[14px] text-ink no-underline hover:underline aria-[current=page]:font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
  return (
    <header className="flex-none bg-studio-canvas">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-7 gap-y-2 px-4 py-2.5 sm:px-8">
        <Link
          to="/"
          className="flex min-h-[36px] items-center gap-2 text-ink no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <OstrichBrand compact />
        </Link>
        <nav aria-label="Main" className="flex flex-wrap gap-x-6 gap-y-1">
          <NavLink to="/projects" end className={link}>
            Projects
          </NavLink>
          <NavLink to="/gallery" end className={link}>
            Gallery
          </NavLink>
          <a
            href="/agents/drone-study.md"
            title="How an agent writes a drone study file"
            className={link}
          >
            Agent guide
          </a>
        </nav>
      </div>
    </header>
  );
}
