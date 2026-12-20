import { useMutation, useQuery } from "@tanstack/react-query";
import {
  createColumnHelper,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useState } from "react";

import { judge, score } from "../model/objectives";
import {
  briefOf,
  reviewProposal,
  type Change,
  type Review,
} from "../model/proposals";
import { useStudy } from "../state/StudyProvider";
import { CompareTable } from "../ui/CompareTable";
import { Button, Notice } from "../ui/controls";
import { DataTable } from "../ui/DataTable";
import { downloadJson } from "../ui/download";
import { PanelSection, StepFrame } from "../ui/StepFrame";

const column = createColumnHelper<Change>();
const COLUMNS = [
  column.accessor("label", { header: "Entry" }),
  column.accessor("before", { header: "Now" }),
  column.accessor("after", { header: "Proposed" }),
];

function ProposalReview({
  review,
  onAccept,
  onDiscard,
}: {
  review: Extract<Review, { status: "ok" }>;
  onAccept: () => void;
  onDiscard: () => void;
}) {
  const { draft } = useStudy().study;
  const table = useReactTable({
    data: review.changes,
    columns: COLUMNS,
    getCoreRowModel: getCoreRowModel(),
  });
  const now = judge(draft);
  const then = judge(review.next);
  const gain =
    now.values && then.values && !then.refusal
      ? score(draft, now.values, then.values)
      : null;
  return (
    <section aria-label="Proposed changes" className="flex flex-col gap-5">
      <p className="m-0 max-w-[70ch] whitespace-pre-wrap text-copy text-ink">
        {review.reason}
      </p>
      <DataTable table={table} />
      <CompareTable
        draft={draft}
        rows={[
          { id: "now", label: "Now", judged: now, score: now.values && 1 },
          { id: "then", label: "Proposed", judged: then, score: gain },
        ]}
      />
      {review.conflicts.map((message) => (
        <Notice key={message}>{message}</Notice>
      ))}
      <div className="flex flex-wrap gap-3">
        <Button primary onClick={onAccept}>
          Accept changes
        </Button>
        <Button onClick={onDiscard}>Discard</Button>
      </div>
    </section>
  );
}

export function ProposalsStep() {
  const { study, update } = useStudy();
  const { draft } = study;
  const [text, setText] = useState("");
  const copy = useMutation({
    mutationFn: async () =>
      navigator.clipboard.writeText(
        JSON.stringify(await briefOf(draft), null, 2)
      ),
  });
  const { data: review } = useQuery({
    queryKey: ["drone-proposal", text, draft],
    queryFn: () => reviewProposal(draft, text),
    enabled: text.trim() !== "",
    staleTime: Infinity,
    gcTime: 0,
  });

  return (
    <StepFrame
      step="proposals"
      title="Ask an assistant for changes"
      alerts={
        copy.isError ? (
          <Notice>The browser blocked copying. Download the brief.</Notice>
        ) : null
      }
      after={
        <PanelSection title="Brief">
          <p className="mb-3 mt-0">
            Give the brief to an assistant and paste its reply on the left.
            Nothing is sent from here.
          </p>
          <div className="flex flex-col gap-2">
            <Button primary onClick={() => copy.mutate()}>
              {copy.isSuccess ? "Brief copied" : "Copy brief"}
            </Button>
            <Button
              onClick={async () =>
                downloadJson("drone-brief.json", await briefOf(draft))
              }
            >
              Download brief
            </Button>
          </div>
        </PanelSection>
      }
    >
      <div className="flex flex-col gap-6">
        <label className="block text-copy text-ink">
          Reply
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={review?.status === "ok" ? 4 : 12}
            spellCheck={false}
            className="mt-2 block w-full studio-panel p-3.5 text-copy text-ink outline-none focus:ring-2 focus:ring-ink"
          />
        </label>
        {review?.status === "refused" ? (
          <Notice>
            <span className="block">Nothing was changed.</span>
            {review.problems.map((problem) => (
              <span key={problem} className="mt-1 block">
                {problem}
              </span>
            ))}
          </Notice>
        ) : null}
        {review?.status === "ok" ? (
          <ProposalReview
            review={review}
            onDiscard={() => setText("")}
            onAccept={() => {
              update((current) =>
                current.draft === draft
                  ? { ...current, draft: review.next }
                  : current
              );
              setText("");
            }}
          />
        ) : null}
      </div>
    </StepFrame>
  );
}
