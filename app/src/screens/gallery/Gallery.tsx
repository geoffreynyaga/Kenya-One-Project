import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { PAGE_BUTTON, PAGE_FOCUS } from "../../components/pageButton";
import { downloadJson } from "../../drones/ui/download";
import {
  formatFormLabel,
  formatPaxLabel,
  GALLERY_DESIGNS,
  type GalleryDesign,
  type GalleryDesignType,
} from "./galleryData";

type TypeFilter = "all" | GalleryDesignType;

function parseTypeFilter(raw: string | null): TypeFilter {
  if (raw === "aircraft" || raw === "drone") return raw;
  if (raw === "drones") return "drone";
  return "all";
}

function DownloadIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className="h-4 w-4 flex-none"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10 3v10" />
      <path d="M6.25 9.75 10 13.5l3.75-3.75" />
      <path d="M4 16.25h12" />
    </svg>
  );
}

function DesignCard({
  design,
  eager,
}: {
  design: GalleryDesign;
  eager: boolean;
}) {
  const [viewIndex, setViewIndex] = useState(0);
  const activeView = design.views[viewIndex] ?? design.views[0];
  const typeLabel = design.type === "aircraft" ? "Aircraft" : "Drone";
  const formLabel = formatFormLabel(design.form);
  const paxLabel = formatPaxLabel(design);

  return (
    <article className="mb-6 break-inside-avoid overflow-hidden rounded-lg bg-studio-panel">
      <div className="bg-studio-canvas">
        <img
          src={activeView.src}
          alt={activeView.alt}
          width={activeView.width}
          height={activeView.height}
          loading={eager ? "eager" : "lazy"}
          className="block h-auto w-full"
        />
      </div>

      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="m-0 text-[20px] font-semibold leading-[1.25] tracking-[-0.01em] text-ink">
            {design.name}
          </h2>
          <span className="flex-none rounded-md bg-studio-fill px-2.5 py-1 text-[13px] font-medium text-ink-body">
            {typeLabel}
          </span>
        </div>

        {design.views.length > 1 ? (
          <div
            role="group"
            aria-label={`${design.name} view`}
            className="flex gap-[3px] rounded-md bg-studio-trough p-[3px]"
          >
            {design.views.map((view, index) => (
              <button
                key={view.label}
                type="button"
                aria-pressed={viewIndex === index}
                onClick={() => setViewIndex(index)}
                className={`min-h-[38px] flex-1 rounded-[5px] px-3 text-[14px] font-medium transition-colors ${PAGE_FOCUS} ${
                  viewIndex === index
                    ? "bg-ink text-white"
                    : "text-ink-body hover:bg-studio-rule"
                }`}
              >
                {view.label}
              </button>
            ))}
          </div>
        ) : null}

        <dl className="m-0 grid grid-cols-3 gap-x-3 gap-y-2 border-y border-studio-fill py-3 text-[14px]">
          <div>
            <dt className="text-[13px] text-ink-muted">Type</dt>
            <dd className="m-0 font-medium text-ink">{typeLabel}</dd>
          </div>
          <div>
            <dt className="text-[13px] text-ink-muted">Form</dt>
            <dd className="m-0 font-medium text-ink">{formLabel}</dd>
          </div>
          <div>
            <dt className="text-[13px] text-ink-muted">Pax</dt>
            <dd className="m-0 font-medium text-ink">{paxLabel}</dd>
          </div>
        </dl>

        <p className="m-0 text-pretty text-[14px] leading-[1.45] text-ink-body">
          {design.summary}
        </p>

        <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px]">
          {design.specs.map(({ label, value }) => (
            <div
              key={label}
              className="flex items-baseline justify-between gap-2 border-b border-studio-fill pb-1"
            >
              <dt className="text-ink-muted">{label}</dt>
              <dd className="m-0 text-right font-medium text-ink">{value}</dd>
            </div>
          ))}
        </dl>

        <button
          type="button"
          aria-label={`Download ${design.name} JSON`}
          onClick={() => downloadJson(design.jsonFilename, design.buildJson())}
          className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-studio-fill px-4 text-[15px] font-semibold text-ink transition-colors hover:bg-studio-trough active:bg-studio-rule ${PAGE_FOCUS}`}
        >
          <DownloadIcon />
          <span>Download JSON</span>
        </button>
      </div>
    </article>
  );
}

export default function Gallery() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const typeFilter = parseTypeFilter(searchParams.get("type"));
  const formFilter = searchParams.get("form") ?? "all";

  const availableForms = useMemo(() => {
    const pool =
      typeFilter === "all"
        ? GALLERY_DESIGNS
        : GALLERY_DESIGNS.filter((item) => item.type === typeFilter);
    return Array.from(new Set(pool.map((item) => item.form)));
  }, [typeFilter]);

  const activeForm = availableForms.includes(formFilter) ? formFilter : "all";

  const visibleDesigns = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return GALLERY_DESIGNS.filter((design) => {
      if (typeFilter !== "all" && design.type !== typeFilter) return false;
      if (activeForm !== "all" && design.form !== activeForm) return false;
      if (!needle) return true;
      return (
        design.name.toLowerCase().includes(needle) ||
        design.form.toLowerCase().includes(needle) ||
        design.type.toLowerCase().includes(needle) ||
        formatPaxLabel(design).toLowerCase().includes(needle) ||
        design.summary.toLowerCase().includes(needle)
      );
    });
  }, [activeForm, query, typeFilter]);

  const updateParams = (nextType: TypeFilter, nextForm: string) => {
    const params: Record<string, string> = {};
    if (nextType !== "all") params.type = nextType;
    if (nextForm !== "all") params.form = nextForm;
    setSearchParams(params);
  };

  const countLabel =
    visibleDesigns.length === 1
      ? "1 design"
      : `${visibleDesigns.length} designs`;

  return (
    <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-20 pt-10 text-[16px] leading-[1.5] text-ink sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-[680px]">
          <h1 className="m-0 text-section text-ink">Design gallery</h1>
          <p className="m-0 pt-3 text-pretty text-[18px] text-ink-body">
            Every 3D aircraft and drone design created in Ostrich, ready to
            inspect and download as JSON.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/projects/create" className={PAGE_BUTTON.ink}>
            New aircraft
          </Link>
          <Link to="/drones/create" className={PAGE_BUTTON.ink}>
            New drone
          </Link>
        </div>
      </header>

      <section
        aria-label="Filter designs"
        className="flex flex-col gap-3 pb-6 pt-8"
      >
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            aria-label="Find a design"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Find by name, form or type"
            className={`min-h-[44px] min-w-0 flex-[1_1_260px] rounded-lg bg-studio-panel px-4 text-ink placeholder:text-ink-muted ${PAGE_FOCUS}`}
          />
          <div
            role="group"
            aria-label="Filter by type"
            className="flex gap-[3px] rounded-lg bg-studio-trough p-[3px]"
          >
            {(
              [
                ["all", "All"],
                ["aircraft", "Aircraft"],
                ["drone", "Drones"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={typeFilter === value}
                onClick={() => updateParams(value, "all")}
                className={`min-h-[38px] rounded-md px-4 font-medium transition-colors ${PAGE_FOCUS} ${
                  typeFilter === value
                    ? "bg-ink text-white"
                    : "text-ink-body hover:bg-studio-rule"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div
          role="group"
          aria-label="Filter by form"
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            aria-pressed={activeForm === "all"}
            onClick={() => updateParams(typeFilter, "all")}
            className={`min-h-[44px] rounded-lg px-3.5 text-[14px] font-medium transition-colors ${PAGE_FOCUS} ${
              activeForm === "all"
                ? "bg-ink text-white"
                : "bg-studio-panel text-ink-body hover:bg-studio-trough"
            }`}
          >
            All forms
          </button>
          {availableForms.map((form) => (
            <button
              key={form}
              type="button"
              aria-pressed={activeForm === form}
              onClick={() => updateParams(typeFilter, form)}
              className={`min-h-[44px] rounded-lg px-3.5 text-[14px] font-medium transition-colors ${PAGE_FOCUS} ${
                activeForm === form
                  ? "bg-ink text-white"
                  : "bg-studio-panel text-ink-body hover:bg-studio-trough"
              }`}
            >
              {formatFormLabel(form)}
            </button>
          ))}
        </div>

        <p className="m-0 text-[14px] text-ink-muted" aria-live="polite">
          Showing {countLabel}
        </p>
      </section>

      {visibleDesigns.length > 0 ? (
        <section
          aria-label="3D design gallery"
          className="columns-1 gap-6 sm:columns-2 lg:columns-3"
        >
          {visibleDesigns.map((design, index) => (
            <DesignCard key={design.id} design={design} eager={index < 3} />
          ))}
        </section>
      ) : (
        <section
          aria-label="No matching designs"
          className="rounded-lg bg-studio-panel p-8"
        >
          <p className="m-0 pb-4 text-ink-body">
            No design matches that filter. Clear the search or show all designs.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              updateParams("all", "all");
            }}
            className={PAGE_BUTTON.quiet}
          >
            Show all designs
          </button>
        </section>
      )}

      <p className="m-0 pt-4 text-[14px] text-ink-muted">
        Drone JSON files use the Ostrich study format and can be dropped onto{" "}
        <Link to="/projects" className={`text-ink underline ${PAGE_FOCUS}`}>
          Projects
        </Link>{" "}
        or{" "}
        <Link to="/drones" className={`text-ink underline ${PAGE_FOCUS}`}>
          Drone studies
        </Link>{" "}
        to import directly.
      </p>
    </main>
  );
}
