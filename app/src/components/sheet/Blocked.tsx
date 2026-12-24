import { useContext } from "react";
import { Link } from "react-router-dom";

import { SHEETS } from "../../navigation/sheets";
import { listOf } from "./listOf";
import { SheetShell } from "./SheetFrame";
import type { Waiting } from "./waiting";

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** In place of a result: what it waits for, by the sheet that settles it. */
export function Blocked({
  waiting,
  problems = [],
}: {
  waiting: Waiting[];
  /** Why the numbers have no answer, once everything is entered. */
  problems?: string[];
}) {
  const { href } = useContext(SheetShell);
  const groups = [...SHEETS, { label: "This sheet", path: null }]
    .map(({ label, path }) => ({
      label,
      path,
      needs: [
        ...new Set(
          waiting.filter((item) => item.path === path).map(({ need }) => need)
        ),
      ],
    }))
    .filter(({ needs }) => needs.length);

  if (!groups.length)
    return (
      <div role="alert" className="flex max-w-[80ch] flex-col gap-2 rounded-lg bg-accent-wash px-5 py-4 text-accent-dark">
        {problems.map((problem) => (
          <p key={problem} className="m-0">
            {problem}
          </p>
        ))}
      </div>
    );

  return (
    <section role="status" className="max-w-[640px]">
      <h2 className="m-0 text-[16px] font-normal text-ink-body">
        This result waits for:
      </h2>
      <dl className="m-0 mt-3 grid grid-cols-[minmax(110px,auto)_1fr] gap-x-6 gap-y-3">
        {groups.map(({ label, path, needs }) => (
          <div key={label} className="contents">
            <dt className="font-medium text-ink">
              {path && href ? (
                <Link
                  to={href(path)}
                  className="text-ink underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  {label}
                </Link>
              ) : (
                label
              )}
            </dt>
            <dd className="m-0">{sentence(listOf(needs))}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
