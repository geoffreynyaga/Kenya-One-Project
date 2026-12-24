import { SHEETS } from "../navigation/sheets";
import { DEFAULT_SITE_URL, toAbsoluteUrl } from "./siteUrl";

export interface PageMetadata {
  title: string;
  description: string;
  canonical: string | null;
  robots: string;
}

const HOME_DESCRIPTION =
  "Size general aviation aircraft and drones in Ostrich. Compare weight, drag and power for MDO studies and import drone files for AI-assisted aircraft design.";

const DRONES_DESCRIPTION =
  "Design and size hand-launched, catapult, runway, and VTOL fixed-wing drones in the browser. Explore mission range, altitude, payload, equipment selection, mass, energy, and reference airframes.";

const SHEET_TITLES: Record<string, string> = {
  "/mtow": "Takeoff Weight (MTOW) Sizing",
  "/sref": "Wing Area & Power Sizing",
  "/performance-constraints": "Mission Constraint Analysis",
  "/stall-limits": "Stall Limits",
  "/detailed-weights": "Detailed Component Weights",
  "/vn-diagram": "V-n Flight Envelope",
  "/wing-and-airfoil": "Wing & Airfoil Selection",
  "/drag-analysis": "Drag Buildup Analysis",
  "/wing-structural": "Wing Structural Loads",
  "/aircraft-layout": "3D Aircraft Layout",
  "/cost-analysis": "Aircraft Cost Analysis",
  "/performance/take-off": "Takeoff Performance",
  "/performance/climb": "Climb Performance",
  "/performance/cruise": "Cruise Performance",
  "/performance/range": "Range & Endurance",
  "/performance/landing": "Landing Performance",
  "/control/tail-arm": "Tail Arm Sizing",
  "/control/aileron": "Aileron Sizing",
  "/control/elevator": "Elevator Sizing",
  "/control/rudder": "Rudder Sizing",
};

const DRONE_STEP_LABELS: Record<string, string> = {
  mission: "Mission",
  range: "Range",
  altitude: "Altitude",
  time: "Time",
  payload: "Payload",
  launch: "Launch",
  layout: "Layout",
  review: "Review",
  design: "Design",
  equipment: "Equipment",
  sizing: "Sizing",
  energy: "Energy",
  evidence: "Evidence",
  objectives: "Objectives",
  search: "Search",
  proposals: "Proposals",
  revisions: "Revisions",
  compare: "Compare",
  export: "Export",
  name: "Rename Study",
};

function normalizePathname(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed || "/";
}

export function resolveRouteMetadata(
  pathname: string,
  siteUrl: string = DEFAULT_SITE_URL
): PageMetadata {
  const path = normalizePathname(pathname);

  if (path === "/") {
    return {
      title: "Aircraft Design for General Aviation and Drones | Ostrich",
      description: HOME_DESCRIPTION,
      canonical: toAbsoluteUrl("/", siteUrl),
      robots: "index, follow",
    };
  }

  if (path === "/projects") {
    return {
      title: "Projects — Ostrich",
      description: HOME_DESCRIPTION,
      canonical: toAbsoluteUrl("/", siteUrl),
      robots: "noindex, follow",
    };
  }

  if (path === "/gallery") {
    return {
      title: "3D Aircraft and Drone Design Gallery — Ostrich",
      description:
        "Explore 3D conceptual aircraft and drone designs created in Ostrich, from single-engine pistons, turboprops, canards, sailplanes, and jets to VTOL, blended-wing, and tail-sitter drones, with JSON downloads for each design.",
      canonical: toAbsoluteUrl("/gallery", siteUrl),
      robots: "index, follow",
    };
  }

  if (path === "/projects/create") {
    return {
      title: "Create Aircraft Project — Ostrich",
      description:
        "Start a new conceptual aircraft design project by choosing an aircraft class, from single-engine general aviation and sailplanes to jets and uncrewed aircraft.",
      canonical: toAbsoluteUrl("/projects/create", siteUrl),
      robots: "index, follow",
    };
  }

  if (path === "/drones") {
    return {
      title: "Drone Design Studies — Fixed-Wing & VTOL UAV Sizing — Ostrich",
      description: DRONES_DESCRIPTION,
      canonical: toAbsoluteUrl("/drones", siteUrl),
      robots: "index, follow",
    };
  }

  if (path === "/drones/create") {
    return {
      title: "Create Drone Study — Ostrich",
      description:
        "Start an empty fixed-wing or VTOL drone study or load an existing reference aircraft design to size mission range, mass, equipment, and energy.",
      canonical: toAbsoluteUrl("/drones/create", siteUrl),
      robots: "index, follow",
    };
  }

  const projectMatch = /^\/projects\/[^/]+(\/.*)?$/.exec(path);
  if (projectMatch) {
    const sheetPath = projectMatch[1] ?? "/mtow";
    const sheet = SHEETS.find(({ path: at }) => `/${at}` === sheetPath);
    const label =
      SHEET_TITLES[sheetPath] ?? sheet?.label ?? "Aircraft Project";
    return {
      title: `${label} — Ostrich`,
      description: HOME_DESCRIPTION,
      canonical: toAbsoluteUrl("/", siteUrl),
      robots: "noindex, follow",
    };
  }

  const droneMatch = /^\/drones\/[^/]+(?:\/([^/]+))?$/.exec(path);
  if (droneMatch) {
    const stepSlug = droneMatch[1];
    const stepLabel = stepSlug ? DRONE_STEP_LABELS[stepSlug] : undefined;
    const title = stepLabel
      ? `${stepLabel} — Drone Study — Ostrich`
      : "Drone Study — Ostrich";
    return {
      title,
      description: DRONES_DESCRIPTION,
      canonical: toAbsoluteUrl("/drones", siteUrl),
      robots: "noindex, follow",
    };
  }

  return {
    title: "Page Not Found — Ostrich",
    description:
      "The requested page could not be found in Ostrich conceptual aircraft and drone design software.",
    canonical: null,
    robots: "noindex, nofollow",
  };
}
