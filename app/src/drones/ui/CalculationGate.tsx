import { Link } from "react-router-dom";

import type { Unsettled } from "../model/evaluate";
import type { Blocked, Failed } from "../model/inputs";
import { useStudy } from "../state/StudyProvider";
import { STEPS } from "../steps";
import { Notice } from "./controls";
import { ConfirmStarts } from "./Estimate";
import { Unavailable } from "./Unavailable";

/** Says what a result is waiting for and links to each step that owns it. */
export function CalculationGate({
  result,
}: {
  result: Blocked | Failed | Unsettled;
}) {
  const { study, starts } = useStudy();
  if (result.status === "failed") return <Notice>{result.message}</Notice>;
  if (result.status === "not-converged")
    return (
      <Notice>
        The mass had not settled after {result.rounds} rounds, so no result is
        shown.
      </Notice>
    );
  const waiting = STEPS.map((step) => ({
    ...step,
    labels: [
      ...result.missing
        .filter((field) => field.step === step.path)
        .map((field) => field.label),
      ...result.conflicts
        .filter((conflict) => conflict.step === step.path)
        .map((conflict) => conflict.message),
    ],
  })).filter(({ labels }) => labels.length > 0);
  const unsourced = result.missing.filter(
    ({ id, step }) => step === "sizing" && !starts.byId.has(id)
  );
  return (
    <Unavailable>
      <p className="m-0 mb-4">This result waits for:</p>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-copy">
        {waiting.map(({ path, label, labels }) => (
          <div key={path} className="contents">
            <dt>
              <Link
                to={`/drones/${study.id}/${path}`}
                className="font-medium text-ink"
              >
                {label}
              </Link>
            </dt>
            <dd className="m-0 text-ink-body">{labels.join(", ")}</dd>
          </div>
        ))}
      </dl>
      {unsourced.length ? (
        <p className="mb-0 mt-4">
          There is no published estimate for{" "}
          {unsourced.map(({ label }) => label.toLowerCase()).join(" or ")}.
          Enter it from your battery data.
        </p>
      ) : null}
      <div className="mt-5 overflow-hidden rounded-lg text-copy empty:hidden">
        <ConfirmStarts />
      </div>
    </Unavailable>
  );
}
