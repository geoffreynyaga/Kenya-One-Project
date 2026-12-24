import { useMemo } from "react";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";

import {
  DRAG_FIELDS,
  dragBuildup,
  type DragItem,
} from "../model/dragBuildup";
import { toText, writeChoices } from "../model/fields";
import { FRICTION } from "../model/sizingFields";
import { useStudy } from "../state/StudyProvider";
import { Button } from "../ui/controls";
import { EntryRow } from "../ui/EntryRow";
import { PanelSection, StepFrame } from "../ui/StepFrame";
import { Unavailable } from "../ui/Unavailable";

const column = createColumnHelper<DragItem>();
const formatRe = (re: number | null) => {
  if (re === null) return "";
  return re >= 1e6 ? `${(re / 1e6).toFixed(2)}M` : `${Math.round(re / 1000)}k`;
};

export function DragStep() {
  const { study, update } = useStudy();
  const { draft } = study;
  const result = useMemo(() => dragBuildup(draft), [draft]);
  const ok = result.status === "ok" ? result : null;

  const columns = useMemo(
    () => [
      column.accessor("label", {
        header: "Component",
        cell: (info) => <span className="font-medium text-ink">{info.getValue()}</span>,
      }),
      column.accessor("reynolds", {
        header: "Re",
        cell: (info) => formatRe(info.getValue()),
      }),
      column.accessor("cf", {
        header: "Cf × 10⁴",
        cell: (info) =>
          info.getValue() === null ? "" : toText(info.getValue()! * 1e4, 1),
      }),
      column.accessor("formFactor", {
        header: "FF",
        cell: (info) =>
          info.getValue() === null ? "" : toText(info.getValue()!, 2),
      }),
      column.accessor("cd0", {
        header: "CD0 × 10⁴",
        cell: (info) => (
          <span className="font-semibold text-ink">
            {toText(info.getValue() * 1e4, 1)}
          </span>
        ),
      }),
      column.accessor("note", {
        header: "Basis",
        cell: (info) => <span className="text-ink-muted">{info.getValue()}</span>,
      }),
    ],
    []
  );

  const table = useReactTable({
    data: ok?.items ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const topItem = ok?.items.reduce((top, item) =>
    item.cd0 > top.cd0 ? item : top
  );
  const topName = topItem?.label.replace(/^[A-Z](?=[a-z])/, (first) =>
    first.toLowerCase()
  );
  const largest = ok
    ? Math.max(...ok.items.map((item) => item.cd0), ok.excrescenceCd0, 1e-6)
    : 1;

  return (
    <StepFrame
      step="drag"
      title={ok ? `Most drag comes from the ${topName}` : "Drag"}
      note={
        ok && topItem
          ? `That is ${Math.round((topItem.cd0 / ok.totalCd0) * 100)}% of the drag without lift.`
          : undefined
      }
      summary={[
        { label: "Zero-lift drag", value: ok && toText(ok.totalCd0, 4) },
        {
          label: "Equivalent friction",
          value: ok && toText(ok.equivalentCfe, 5),
        },
        {
          label: "Friction entered in Sizing",
          value: ok?.enteredCfe !== null && ok ? toText(ok.enteredCfe, 5) : null,
        },
        {
          label: "Wing Reynolds number",
          value: ok && formatRe(ok.wingMacRe),
        },
      ]}
      rail={DRAG_FIELDS.map((field) => (
        <EntryRow key={field.id} field={field} />
      ))}
      after={
        ok ? (
          <PanelSection
            title="Apply to sizing"
            hint={{
              label: "Apply to sizing",
              body: "Sizing and Energy compute CD0 from Cfe × (Swet / Sref). Copying the equivalent Cfe here links this component build-up into mass and battery calculations.",
              cite: "Raymer, Aircraft Design, 6th ed., §12.5",
            }}
          >
            <Button
              primary
              onClick={() =>
                update((prev) => ({
                  ...prev,
                  draft: writeChoices(prev.draft, {
                    [FRICTION.id]: toText(ok.equivalentCfe, 5),
                  }),
                }))
              }
            >
              Use Cfe {toText(ok.equivalentCfe, 5)} in Sizing
            </Button>
          </PanelSection>
        ) : undefined
      }
    >
      {ok ? (
        <div className="flex flex-col gap-7">
          <div>
            <h2 className="mb-3 mt-0 text-lead font-semibold text-ink">
              Drag without lift, by component
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full max-w-[920px] border-collapse text-copy">
                <thead>
                  {table.getHeaderGroups().map((group) => (
                    <tr key={group.id} className="border-b border-studio-fill text-left text-small text-ink-muted">
                      {group.headers.map((header) => (
                        <th key={header.id} className="py-2 pr-4 font-medium">
                          {header.isPlaceholder
                            ? null
                            : flexRender(
                                header.column.columnDef.header,
                                header.getContext()
                              )}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody>
                  {table.getRowModel().rows.map((row) => (
                    <tr key={row.id} className="border-b border-studio-fill">
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="py-2 pr-4 text-ink-body">
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr className="border-b border-studio-fill">
                    <td colSpan={4} className="py-2 pr-4 font-medium text-ink">
                      Leakage and excrescence
                    </td>
                    <td className="py-2 pr-4 font-semibold text-ink">
                      {toText(ok.excrescenceCd0 * 1e4, 1)}
                    </td>
                    <td className="py-2 pr-4 text-ink-muted">
                      Percentage of component sum
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={4} className="py-2.5 pr-4 font-semibold text-ink">
                      Total CD0
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-ink">
                      {toText(ok.totalCd0 * 1e4, 1)}
                    </td>
                    <td className="py-2.5 pr-4 text-ink-muted">
                      CD0 = {toText(ok.totalCd0, 4)}, Swet/Sref ={" "}
                      {toText(ok.wettedM2 / ok.wingAreaM2, 2)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <table className="w-full max-w-[860px] border-collapse">
            <caption className="mb-3 text-left text-copy font-semibold text-ink">
              Share of zero-lift drag
            </caption>
            <tbody>
              {[
                ...ok.items.map(({ label, cd0 }) => ({ label, cd0 })),
                { label: "Leakage & misc", cd0: ok.excrescenceCd0 },
              ].map(({ label, cd0 }) => (
                <tr key={label}>
                  <th
                    scope="row"
                    className="w-[180px] py-1.5 text-left text-copy font-normal text-ink-body"
                  >
                    {label}
                  </th>
                  <td className="py-1.5" aria-hidden="true">
                    <div
                      className="h-3.5 rounded-sm bg-ink"
                      style={{ width: `${(cd0 / largest) * 100}%` }}
                    />
                  </td>
                  <td className="w-[90px] py-1.5 pl-4 text-right text-copy text-ink">
                    {Math.round((cd0 / ok.totalCd0) * 100)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Unavailable>
          {result.status === "blocked" ? result.message : ""}
        </Unavailable>
      )}
    </StepFrame>
  );
}
