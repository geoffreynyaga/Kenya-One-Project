import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center bg-panel bg-draft bg-grid-32 px-5 py-16 sm:px-[34px]">
      <section className="w-full max-w-[540px] border border-rule bg-field p-8">
        <p className="mb-3 font-mono text-label font-medium tracking-label text-accent">
          404 · NOT FOUND
        </p>
        <h1 className="mb-3 text-[26px] font-normal leading-[1.15] text-ink">
          Page not found
        </h1>
        <p className="mb-7 text-[13.5px] leading-6 text-ink-muted">
          The page you requested does not exist. Start from the aircraft
          projects index or open the drone design workspace.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/"
            className="border border-accent bg-accent px-5 py-2.5 font-mono text-meta font-medium tracking-label text-white no-underline hover:bg-accent-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            PROJECTS
          </Link>
          <Link
            to="/drones"
            className="border border-rule bg-paper px-5 py-2.5 font-mono text-meta font-medium tracking-label text-ink no-underline hover:border-accent hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            DRONE STUDIES
          </Link>
        </div>
      </section>
    </main>
  );
}
