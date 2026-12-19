import { lazy, Suspense, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { Geometry } from "../model/designFields";
import { evaluate } from "../model/evaluate";
import {
  axisKeys,
  balance,
  coordinate,
  equipment,
  keyFor,
  placement,
} from "../model/equipment";
import { readText, toText, writeChoices } from "../model/fields";
import { useStudy } from "../state/StudyProvider";
import { CalculationGate } from "./CalculationGate";
const Scene = lazy(() => import("./EquipmentScene"));

export function EquipmentView({ geometry }: { geometry: Geometry }) {
  const { study, update } = useStudy();
  const { draft } = study;
  const result = useMemo(() => evaluate(draft), [draft]);
  const [id, select] = useState("battery");
  const [landing, setLanding] = useState(false);
  const parts = equipment(
    draft,
    geometry,
    result.status === "ok" ? result : null,
    landing
  );
  const selected = parts.find((p) => p.id === id) ?? parts[0];
  const write = (changes: Record<string, string>) =>
    update((current) => ({
      ...current,
      draft: writeChoices(current.draft, changes),
    }));
  const cg = balance(parts);
  const pending = parts.filter((p) => p.provisional);
  const confirmed =
    draft.choices.equipmentSetup ===
    String(draft.choices.motorCount ?? "2") +
      "-" +
      (draft.choices.payloadShape ?? "cargo");
  const ready = confirmed ? cg : null;
  const fmt = (kg: number | null) =>
    kg === null ? "—" : toText(kg * 1000, 1) + " g";
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-body">
        <label>
          Motors{" "}
          <select
            className="bg-field p-1"
            value={draft.choices.motorCount ?? "2"}
            onChange={(e) => write({ motorCount: e.target.value })}
          >
            {[1, 2, 4].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Payload{" "}
          <select
            className="bg-field p-1"
            value={draft.choices.payloadShape ?? "cargo"}
            onChange={(e) => write({ payloadShape: e.target.value })}
          >
            <option value="cargo">Cargo</option>
            <option value="camera">Camera</option>
          </select>
        </label>
        <label>
          Load{" "}
          <select
            className="bg-field p-1"
            value={landing ? "landing" : "launch"}
            onChange={(e) => setLanding(e.target.value === "landing")}
          >
            <option value="launch">Launch</option>
            <option value="landing">Landing</option>
          </select>
        </label>
        {(!confirmed || pending.length > 0) && (
          <span className="font-mono text-accent-dark">PROVISIONAL</span>
        )}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_215px]">
        <div className="min-w-0">
          {geometry.thickness === null ? (
            <p>Enter the wing thickness to see the shell.</p>
          ) : (
            <Suspense fallback={<p>Loading 3D view…</p>}>
              <Scene
                geometry={geometry}
                parts={parts}
                selected={selected.id}
                cg={ready}
                onSelect={select}
                onMove={(name, point) => write(placement(name, point))}
              />
            </Suspense>
          )}
          <p className="my-2 text-body text-ink-muted">
            Drag a part to move it. Drag the shell to rotate. Use Side for
            height and Detail to zoom in. Shapes illustrate placement only. Fit
            and collisions are unchecked.
          </p>
          <div className="flex flex-wrap items-center gap-3 border-y border-rule py-3">
            <strong className="text-body">
              {selected.name} · {fmt(selected.kg)}
            </strong>
            {axisKeys.map((axis, i) => {
              const key = keyFor(selected.id, axis);
              const value =
                draft.choices[key] ?? toText(selected.point[i] * 1000, 2);
              const reading = readText(value, coordinate);
              return (
                <label key={key} className="text-body">
                  {["Aft", "Right", "Up"][i]} [mm]{" "}
                  <input
                    className="w-20 border-b border-dashed border-ink bg-field p-1 font-mono aria-invalid:text-accent-dark"
                    value={value}
                    inputMode="decimal"
                    aria-invalid={reading.status !== "ok"}
                    onChange={(e) => write({ [key]: e.target.value })}
                  />
                </label>
              );
            })}
          </div>
          <p className="my-2 text-body">
            Zero is the wing root leading edge on the centreline. Negative
            values move forward, left or down.
          </p>
        </div>
        <div className="flex flex-col text-body">
          <h2 className="mb-2 mt-0 font-mono text-note uppercase">
            Components
          </h2>
          {parts.map((p) => (
            <button
              type="button"
              key={p.id}
              aria-pressed={selected === p}
              onClick={() => select(p.id)}
              className="flex items-center justify-between gap-1 border-t border-rule px-2 py-2 text-left hover:bg-panel aria-pressed:bg-ink aria-pressed:text-panel"
            >
              <span>
                {p.name}
                {p.invalid ? " · Invalid" : ""}
              </span>
              <span className="whitespace-nowrap font-mono text-note">
                {fmt(p.kg)}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 border-t border-rule py-3 text-body">
        <strong>Centre of gravity · {landing ? "Landing" : "Launch"}</strong>
        {ready ? (
          <p>
            Pink marker ·{" "}
            {axisKeys
              .map(
                (axis, i) =>
                  axis.toUpperCase() + " " + toText(ready[i] * 1000, 1) + " mm"
              )
              .join(" · ")}
          </p>
        ) : (
          <span> · Unavailable</span>
        )}
        <p className="my-2">
          Masses use the{" "}
          <Link className="underline" to={`/drones/${study.id}/evidence`}>
            Evidence
          </Link>{" "}
          totals. Reference proportions split propulsion, avionics and systems.
          Positions are suggested from the wing and body geometry. The camera
          replaces cargo.
        </p>
        <details className="mb-2 text-ink-muted">
          <summary className="cursor-pointer">
            Mass assumptions and CG formula
          </summary>
          <p>
            Keane et al., Small Unmanned Fixed-wing Aircraft Design, Table 15.1.
            Reference masses in grams give the proportions for motors with
            propellers and controllers (842 to 359), computer and receiver (414
            to 35), servos and remaining systems (116 to 342). Each motor gets
            an equal share. Structure is one movable mass point. CG on each axis
            is the sum of mass × position divided by total mass. This does not
            establish flight stability.
          </p>
        </details>
        {parts.some((p) => p.invalid) ? (
          <p role="alert">Enter a number for each invalid coordinate.</p>
        ) : (
          (!confirmed || pending.length > 0) && (
            <button
              type="button"
              className="bg-ink px-3 py-2 text-panel"
              onClick={() =>
                write({
                  ...Object.assign(
                    {},
                    ...pending.map((p) => placement(p.id, p.point))
                  ),
                  equipmentSetup:
                    String(draft.choices.motorCount ?? "2") +
                    "-" +
                    (draft.choices.payloadShape ?? "cargo"),
                })
              }
            >
              Confirm layout and mass proportions
            </button>
          )
        )}
        {result.status !== "ok" && (
          <details className="mt-3">
            <summary className="cursor-pointer text-accent-dark">
              Resolve mass inputs
            </summary>
            <CalculationGate result={result} />
          </details>
        )}
      </div>
    </>
  );
}
