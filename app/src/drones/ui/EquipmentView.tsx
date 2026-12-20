import { PartSize, BalanceLimits } from "./PackagingControls";
import { clashes, pointMass } from "../model/packaging";
import { counts, changeDriveCount } from "../model/powerSystem";
import { selectedHardware } from "../model/hardware";
import { hasChanges, saveRevision } from "../model/revisions";
import { geometryOf } from "../model/designFields";
import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import type { Geometry } from "../model/designFields";
import { useAtomValue } from "jotai";
import { assemblyAtom } from "../state/studySession";
import {
  axisKeys,
  dimensions,
  fittedKey,
  isFitted,
  OPTIONAL_PARTS,
  optionalParts,
  setupId,
  balance,
  coordinate,
  equipment,
  keyFor,
  placement,
} from "../model/equipment";
import { readText, toText, writeChoices } from "../model/fields";
import { useStudy } from "../state/StudyProvider";
import { CalculationGate } from "./CalculationGate";
import { LegendPanel, Swatch } from "./LegendPanel";
import { LEGEND } from "./equipmentLegend";
const Scene = lazy(() => import("./EquipmentScene"));

export function EquipmentView({ geometry }: { geometry: Geometry }) {
  const { study, starts, update } = useStudy();
  const { draft } = study;
  const result = useAtomValue(assemblyAtom);
  const [id, select] = useState("battery");
  const [landing, setLanding] = useState(false);
  const [rail, setRail] = useState(true);
  const [changing, setChanging] = useState(false);
  const ok = result.status === "ok" ? result : null;
  const loads = [false, true].map((end) =>
    equipment(draft, geometry, ok, end, starts.preview)
  );
  const parts = loads[landing ? 1 : 0];
  const kit = selectedHardware(draft);
  const exact = geometryOf(draft);
  const known = exact.wettedM2 !== null;
  const hits = clashes(draft, exact, parts);
  const unmeasured = parts.filter((p) => !p.sizeMm && !pointMass(p));
  const referenceSizes = Object.fromEntries(
    unmeasured
      .filter((p) => p.estimate?.confirmable)
      .flatMap((p) =>
        dimensions.map((dim, i) => [
          keyFor(p.id, dim),
          toText(p.estimate!.sizeMm[i], 2),
        ])
      )
      .filter(([key]) => !draft.choices[key]?.trim())
  );
  const selected = parts.find((p) => p.id === id) ?? parts[0];
  const write = (changes: Record<string, string>) =>
    update((current) => {
      if (Object.keys(changes).some((k) => current.draft.locked.includes(k)))
        return current;
      return { ...current, draft: writeChoices(current.draft, changes) };
    });
  const changeMotors = async (motorCount: string) => {
    setChanging(true);
    try {
      const base = hasChanges(study)
        ? (await saveRevision(draft))(study)
        : study;
      const updated = changeDriveCount(base.draft, motorCount);
      const keep = await saveRevision(updated);
      update((current) =>
        current.draft === draft
          ? keep({ ...current, revisions: base.revisions, draft: updated })
          : current
      );
    } finally {
      setChanging(false);
    }
  };
  const cg = balance(parts);
  const pending = parts.filter((p) => p.provisional);
  const confirmed = draft.choices.equipmentSetup === setupId(draft);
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
            disabled={changing || draft.locked.includes("motorCount")}
            onChange={(e) => void changeMotors(e.target.value)}
          >
            {counts.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        {parts.some((p) => p.group === "Payload") && (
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
        )}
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
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={rail}
            onChange={(e) => setRail(e.target.checked)}
          />
          Slide battery along X
        </label>
        {optionalParts.map((part) => (
          <label key={part} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={isFitted(draft, part)}
              disabled={draft.locked.includes(fittedKey(part))}
              onChange={(e) => {
                write({ [fittedKey(part)]: e.target.checked ? "yes" : "no" });
                select(e.target.checked ? part : "battery");
              }}
            />
            {OPTIONAL_PARTS[part]}
          </label>
        ))}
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
                rail={rail}
                selected={selected.id}
                cg={ready}
                onSelect={select}
                legend={
                  <LegendPanel
                    parts={parts}
                    selected={selected.id}
                    cg={ready !== null}
                    onSelect={select}
                  />
                }
                onMove={(name, point) => write(placement(name, point))}
              />
            </Suspense>
          )}
          {hits.some((h) => h.ids.includes(selected.id)) && (
            <p className="my-2 text-body text-accent-dark" role="status">
              {hits.find((h) => h.ids.includes(selected.id))?.message}
            </p>
          )}
          <p className="my-2 text-body text-ink-muted">
            Drag a part to move it. Drag the shell to rotate. Use Side for
            height and Detail to zoom in. Parts are drawn at true scale.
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
                    disabled={draft.locked.includes(key)}
                    value={value}
                    inputMode="decimal"
                    aria-invalid={reading.status !== "ok"}
                    onChange={(e) => write({ [key]: e.target.value })}
                  />
                </label>
              );
            })}
          </div>
          <PartSize part={selected} write={write} />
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
              <span className="flex items-center gap-2">
                <Swatch color={LEGEND[p.kind].color} />
                <span>
                  {p.name}
                  {p.invalid && " · Invalid"}
                  {hits.some((h) => h.ids.includes(p.id)) && " · Check"}
                  {!p.sizeMm && !pointMass(p) && " · PROVISIONAL size"}
                </span>
              </span>
              <span className="whitespace-nowrap font-mono text-note">
                {fmt(p.kg)}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 border-t border-rule py-3 text-body">
        {parts.some((p) => p.invalid) ? (
          <p role="alert">Enter a number for each invalid coordinate.</p>
        ) : (
          (!confirmed || pending.length > 0) && (
            <button
              type="button"
              className="bg-ink px-3 py-2 text-panel"
              disabled={!known}
              onClick={() =>
                write({
                  ...Object.assign(
                    {},
                    ...pending.map((p) => placement(p.id, p.point))
                  ),
                  equipmentSetup: setupId(draft),
                })
              }
            >
              {known
                ? "Confirm layout and mass proportions"
                : "Confirm airframe dimensions before placement"}
            </button>
          )
        )}
        <h2 className="text-body font-semibold">Equipment clearance</h2>
        {hits.map((h) => (
          <p className="my-1 text-accent-dark" key={h.message}>
            {h.message}
          </p>
        ))}
        <p className="my-1 text-ink-muted">
          {pending.length > 0 ? "Confirm positions to check placement. " : ""}
          {unmeasured.length > 0
            ? `Parts with a provisional size: ${unmeasured.length}. `
            : ""}
          Checks cover measured boxes, the outer wing and body envelopes and
          front-view propeller spacing. Allow extra room for skins, spars,
          mounts and wiring.
        </p>
        {Object.keys(referenceSizes).length > 0 && (
          <button
            type="button"
            className="my-1 border border-ink px-3 py-2 hover:bg-panel"
            onClick={() => write(referenceSizes)}
          >
            Confirm reference sizes
          </button>
        )}
        <BalanceLimits
          loads={loads}
          geometry={exact}
          confirmed={confirmed}
          write={write}
        />

        {ready ? (
          <p>
            Centre of gravity ·{" "}
            {axisKeys
              .map(
                (axis, i) =>
                  axis.toUpperCase() + " " + toText(ready[i] * 1000, 1) + " mm"
              )
              .join(" · ")}
          </p>
        ) : null}
        <p className="my-2">
          Masses use the{" "}
          <Link className="underline" to={`/drones/${study.id}/evidence`}>
            Evidence
          </Link>{" "}
          totals.{" "}
          {kit
            ? "Motor, propeller, controller and pack masses come from the selected system."
            : "Propulsion uses a mass share."}{" "}
          Avionics and systems use reference proportions. Adding a companion
          computer or power board divides the same total among more parts, so
          raise the total if it left them out. Positions are
          suggested from the wing and body geometry. The camera replaces cargo.
        </p>
        <details className="mb-2 text-ink-muted">
          <summary className="cursor-pointer">
            Mass assumptions and CG formula
          </summary>
          <p>
            Keane et al., Small Unmanned Fixed-wing Aircraft Design, Table 15.1.
            Reference masses in grams give the proportions for motors with
            propellers and controllers (842 to 359), flight controller and
            receiver (414 to 35), servos and remaining systems (116 to 342). A
            companion computer takes a 28.5 g share of avionics and a power
            board 36 g of the remaining systems, from their data sheets. Each
            motor gets an equal share. Structure is one movable mass point. CG on each axis
            is the sum of mass × position divided by total mass. This does not
            establish flight stability.
          </p>
        </details>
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
