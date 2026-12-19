import type { ReactNode } from "react";

import { useStudy } from "../state/StudyProvider";
import { STEPS } from "../steps";
import { ButtonLink } from "./controls";

/** Links to the steps either side of `step`. */
export function StepFooter({ step }: { step: string }) {
  const { study } = useStudy();
  const index = STEPS.findIndex(({ path }) => path === step);
  const previous = STEPS[index - 1];
  const next = STEPS[index + 1];

  return (
    <footer className="sticky bottom-0 flex flex-none items-center justify-between border-t border-rule bg-paper px-5 py-[14px] sm:px-[34px]">
      {previous ? (
        <ButtonLink to={`/drones/${study.id}/${previous.path}`}>
          ← {previous.label}
        </ButtonLink>
      ) : (
        <span />
      )}
      {next ? (
        <ButtonLink primary to={`/drones/${study.id}/${next.path}`}>
          {next.label} →
        </ButtonLink>
      ) : null}
    </footer>
  );
}

/** A step that asks for choices on the drafting grid. */
export function StepFrame({
  step,
  title,
  children,
}: {
  step: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="flex flex-1 flex-col bg-panel bg-draft bg-grid-32">
      <div className="flex flex-1 flex-col gap-7 px-5 pb-9 pt-6 sm:px-[34px]">
        <h1 className="sr-only">{title}</h1>
        {children}
      </div>
      <StepFooter step={step} />
    </main>
  );
}
