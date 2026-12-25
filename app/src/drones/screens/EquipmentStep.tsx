import { useAtomValue } from "jotai";
import { Link } from "react-router-dom";
import { lazy, Suspense, useMemo, useState, type ReactNode } from "react";

import {
  geometryOf,
  type Geometry,
  type Surface,
} from "../model/designFields";
import {
  axisKeys,
  enteredAxes,
  balance,
  dimensions,
  equipment,
  fittedKey,
  isFitted,
  keyFor,
  OPTIONAL_PARTS,
  optionalParts,
  placement,
  setupId,
  type Part,
} from "../model/equipment";
import {
  clearChoice,
  isLocked,
  optionLabel,
  readChoice,
  toText,
  writeChoices,
  type ChoiceField,
} from "../model/fields";
import { ENGINE_INSTALL_KG, isPetrol, ruledOut } from "../model/engine";
import { liftsInHover } from "../model/hover";
import { LIFT, LIFT_LAYOUT } from "../model/layoutFields";
import { liftThatCloses } from "../model/evaluate";
import {
  hasLiftRotors,
  LIFT_ID,
  selectedLift,
  tiltsFront,
} from "../model/liftSystem";
import { roughMasses } from "../model/starts";
import type { Point } from "../model/mesh";
import { clashes, drawnDiscClashes, pointMass } from "../model/packaging";
import { MOUNT } from "../model/payloadFields";
import { changeDriveCount, changeEngineMount } from "../model/powerSystem";
import { readRibs, ribFaces, ribPlan } from "../model/ribs";
import { firstEstimate } from "../model/sizing";
import {
  BSFC_G_KWH,
  PROPULSION_TYPE,
  USABLE_SHARE,
} from "../model/sizingFields";
import { readSpar, sparLine } from "../model/spar";
import type { Draft } from "../model/study";
import type { Tube } from "../model/tube";
import { hasChanges, saveRevision } from "../model/revisions";
import { assemblyAtom, flightDraftAtom } from "../state/studySession";
import { useStudy } from "../state/StudyProvider";
import type { SceneView, Skin } from "../ui/AircraftScene";
import { CalculationGate } from "../ui/CalculationGate";
import { Button, ButtonLink, Notice, SELECT, Todo } from "../ui/controls";
import { BoomSize } from "../ui/BoomSize";
import { useCruiseLift } from "../ui/CruiseLift";
import { EnginePicker } from "../ui/EnginePicker";
import { EntryRow } from "../ui/EntryRow";
import { HardwarePicker } from "../ui/HardwarePicker";
import { LiftPicker } from "../ui/LiftPicker";
import { BalanceLimits, PartSize } from "../ui/PackagingControls";
import { PartPosition } from "../ui/PartPosition";
import { MotorCards } from "../ui/MotorCards";
import { VtolLayoutPanel } from "../ui/VtolLayoutPanel";
import { massLabel } from "../ui/PartsList";
import { PartsLegend } from "../ui/PartsLegend";
import { Segmented } from "../ui/Segmented";
import { RibSize } from "../ui/RibSize";
import { SparSize } from "../ui/SparSize";
import { PanelSection, StepFrame } from "../ui/StepFrame";
import { Unavailable } from "../ui/Unavailable";
import { ViewBar, ViewChoice, ViewToggles } from "../ui/ViewBar";

/** Height of the section menu over the drawing, in pixels. */
const ROOM_TOP = 56;

const AircraftScene = lazy(() => import("../ui/AircraftScene"));

const VIEWS = (["3D", "Top", "Side", "Front", "Detail"] as const).map((id) => ({
  id,
  label: id,
}));

const SKINS: { id: Skin; label: string }[] = [
  { id: "glass", label: "Clear" },
  { id: "open", label: "Cut open" },
  { id: "none", label: "No shell" },
];

const LOAD: ChoiceField = {
  id: "load",
  kind: "choice",
  step: "equipment",
  label: "Load shown",
  hint: "The aircraft as it leaves and as it lands.",
  options: [
    { value: "launch", label: "Launch", note: "With the payload" },
    { value: "landing", label: "Landing", note: "After the payload event" },
  ],
};

const CRUISE_POWER: ChoiceField = {
  ...PROPULSION_TYPE,
  label: "Cruise power",
  options: [
    { value: "battery", label: "Electric", note: "Motors on the battery" },
    { value: "reciprocating", label: "Petrol", note: "One engine" },
  ],
};

const MASS_HINT = {
  label: "Total mass",
  body: "Motor, propeller, controller and pack masses come from the selected power system, or from a mass share without one. A petrol engine brings the mass you enter for its installation, and its fuel is worked out from the flight. Avionics and other systems divide their totals in reference proportions, and each motor gets an equal share. Structure is one movable mass point. The centre of gravity does not establish flight stability.",
  formula: "CG = Σ(mass × position) ÷ Σ mass, on each axis",
  cite: "Keane et al., Small Unmanned Fixed-wing Aircraft Design, Table 15.1",
};

type Section =
  | "motors"
  | "vtol"
  | "battery"
  | "payload"
  | "electronics"
  | "booms"
  | "spar"
  | "ribs"
  | "balance";

const SECTIONS: { id: Section; label: string }[] = [
  { id: "motors", label: "Motors" },
  { id: "vtol", label: "VTOL layout" },
  { id: "battery", label: "Battery" },
  { id: "payload", label: "Payload" },
  { id: "electronics", label: "Electronics" },
  { id: "booms", label: "Booms" },
  { id: "spar", label: "Spar" },
  { id: "ribs", label: "Ribs" },
  { id: "balance", label: "Balance" },
];

/** The section that holds the entries of a part. */
function sectionOf({ kind, group }: Part): Section {
  if (["motor", "lift", "esc"].includes(kind)) return "motors";
  if (kind === "battery" || kind === "fuel") return "battery";
  if (kind === "structure") return "balance";
  return group === "Payload" ? "payload" : "electronics";
}

const sparHalves = (wing: Surface, { outerMm, material }: Tube) => {
  const [from, to] = sparLine(wing);
  return [1, -1].map((side) => ({
    from,
    to: [to[0], side * to[1], to[2]] as Point,
    outerMm,
    material: material.id,
  }));
};

/** The ribs as they are drawn, estimates included. */
function plates(draft: Draft, geometry: Geometry, parts: Part[]) {
  const { wing, body, thickness } = geometry;
  const reading = readRibs(draft);
  if (reading.status !== "ok" || !wing || !thickness) return undefined;
  const { ribs } = reading;
  const plan = ribPlan(wing, body, parts, ribs);
  if (plan.status !== "ok") return undefined;
  return {
    faces: ribFaces(wing, thickness, plan.places, ribs),
    material: ribs.material.id,
  };
}

/** Where everything inside the aircraft goes, what it weighs and where it balances. */
export function EquipmentStep() {
  const { study, starts, update } = useStudy();
  const { draft } = study;
  const result = useAtomValue(assemblyAtom);
  const flightDraft = useAtomValue(flightDraftAtom);
  const geometry = useMemo(() => geometryOf(starts.preview), [starts]);
  const [view, setView] = useState<{ name: SceneView }>({ name: "3D" });
  const [shown, setShown] = useState({
    dimensions: true,
    propellers: true,
    hover: false,
  });
  const [skin, setSkin] = useState<Skin>("glass");
  const [section, setSection] = useState<Section>("motors");
  const [id, setId] = useState("");
  const [landing, setLanding] = useState(false);
  const [rail, setRail] = useState(true);
  const [changing, setChanging] = useState(false);

  const ok = result.status === "ok" ? result : null;
  const sizing = useMemo(() => firstEstimate(flightDraft), [flightDraft]);
  const estimatedMtowKg = sizing.status === "ok" ? sizing.loadedKg : null;
  const betterLift = useMemo(
    () =>
      result.status === "failed" &&
      selectedLift(flightDraft) &&
      !tiltsFront(flightDraft)
        ? liftThatCloses(flightDraft)
        : null,
    [result.status, flightDraft]
  );
  const mtowUpdated =
    ok !== null &&
    estimatedMtowKg !== null &&
    Math.abs(ok.takeoffKg - estimatedMtowKg) >= 0.05;
  let mtowRow: ReactNode;
  if (ok) {
    mtowRow = (
      <div>
        <dt>Takeoff mass (MTOW)</dt>
        <dd className="font-semibold text-ink">{toText(ok.takeoffKg, 2)} kg</dd>
      </div>
    );
  } else if (estimatedMtowKg !== null) {
    mtowRow = (
      <div>
        <dt>Estimated MTOW</dt>
        <dd>
          <span className="rounded bg-attention-wash px-1.5 py-0.5 font-semibold text-ink">
            {toText(estimatedMtowKg, 2)} kg
          </span>
        </dd>
      </div>
    );
  } else {
    mtowRow = (
      <div>
        <dt>Takeoff mass (MTOW)</dt>
        <dd className="text-small text-ink-muted">
          {result.status === "failed" ? "No mass closes" : "Waiting on sizing"}
        </dd>
      </div>
    );
  }
  let mtowNote: string | null = null;
  if (mtowUpdated) {
    mtowNote = `Updated from ${toText(estimatedMtowKg!, 2)} kg initial sizing estimate.`;
  } else if (!ok && estimatedMtowKg !== null) {
    mtowNote =
      "Initial sizing estimate. Updates once detailed mission weights close.";
  }
  const loads = [false, true].map((end) =>
    equipment(draft, geometry, ok, end, starts.preview, roughMasses(starts))
  );
  const parts = loads[landing ? 1 : 0];
  const partsIn = (name: Section) =>
    parts.filter((part) => sectionOf(part) === name);
  const selected: Part | undefined =
    parts.find((part) => part.id === id) ?? partsIn("motors")[0] ?? parts[0];
  const select = (name: string) => {
    const part = parts.find((other) => other.id === name);
    setId(name);
    if (part) setSection(sectionOf(part));
  };
  const open = (name: Section) => {
    const [first] = partsIn(name);
    setSection(name);
    if (first && selected && sectionOf(selected) !== name) setId(first.id);
  };
  const exact = useMemo(() => geometryOf(draft), [draft]);
  const cruise = useCruiseLift(exact);
  const spar = readSpar(starts.preview);
  const ribs = plates(starts.preview, geometry, parts);
  const known = exact.wettedM2 !== null;
  const hits = clashes(draft, exact, parts);
  const pending = parts.filter((part) => part.provisional);
  const confirmed = draft.choices.equipmentSetup === setupId(draft);
  const cgs = loads.map((load) => (confirmed ? balance(load) : null));
  const cg = cgs[landing ? 1 : 0];
  const confirmable = parts.filter(
    (part) => !part.sizeMm && !pointMass(part) && part.estimate?.confirmable
  );
  const referenceSizes = Object.fromEntries(
    confirmable
      .flatMap((part) =>
        dimensions.map((dimension, i) => [
          keyFor(part.id, dimension),
          toText(part.estimate!.sizeMm[i], 2),
        ])
      )
      .filter(([key]) => !draft.choices[key]?.trim())
  );

  const write = (changes: Record<string, string>) =>
    update((current) => {
      if (Object.keys(changes).some((k) => current.draft.locked.includes(k)))
        return current;
      return { ...current, draft: writeChoices(current.draft, changes) };
    });
  const changeMotors = async (count: string) => {
    setChanging(true);
    try {
      const base = hasChanges(study)
        ? (await saveRevision(draft))(study)
        : study;
      const updated = changeDriveCount(base.draft, count);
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

  const lifted = hasLiftRotors(draft);
  const petrol = isPetrol(draft);
  const alerts: ReactNode[] = [];
  if (lifted && !selectedLift(draft))
    alerts.push(
      <Todo
        key="lift"
        {...(section !== "motors" && {
          action: "Go to Motors",
          onAction: () => open("motors"),
        })}
      >
        Choose the lift motors. Their mass is not counted yet.
      </Todo>
    );
  if (parts.some((part) => part.invalid))
    alerts.push(
      <Notice key="invalid">Enter a number for each invalid position.</Notice>
    );
  else if (!known)
    alerts.push(
      <Todo key="airframe">
        <p className="m-0 mb-2">
          Confirm the airframe dimensions before placing equipment.
        </p>
        <ButtonLink to={`/drones/${study.id}/design`}>Go to Design</ButtonLink>
      </Todo>
    );
  else if (!confirmed || pending.length > 0)
    alerts.push(
      <Todo
        key="layout"
        action="Confirm layout and mass proportions"
        onAction={() =>
          write({
            ...Object.assign(
              {},
              ...pending.map((part) =>
                placement(part.id, part.point, enteredAxes(part))
              )
            ),
            equipmentSetup: setupId(draft),
          })
        }
      >
        Part positions and mass proportions are estimates.
      </Todo>
    );
  if (Object.keys(referenceSizes).length > 0)
    alerts.push(
      <Todo
        key="sizes"
        action="Confirm reference sizes"
        onAction={() => write(referenceSizes)}
      >
        {confirmable.length === 1
          ? "1 part has an estimated size."
          : `${confirmable.length} parts have estimated sizes.`}
      </Todo>
    );
  const crossing = drawnDiscClashes(parts);
  const movable = parts
    .filter(({ provisional }) => !provisional)
    .filter(liftsInHover)
    .flatMap((part) => axisKeys.map((axis) => keyFor(part.id, axis)))
    .filter((key) => !isLocked(draft, key));
  if (crossing.length > 0 && movable.length > 0)
    alerts.push(
      <Todo
        key="discs"
        action="Move the lift motors clear"
        onAction={() =>
          update((current) => ({
            ...current,
            draft: movable.reduce(clearChoice, current.draft),
          }))
        }
      >
        Propellers overlap: {crossing[0].message}
      </Todo>
    );
  if (hits.length > 0)
    alerts.push(
      <Notice key="clearance">
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {hits.map(({ message }) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      </Notice>
    );
  if (result.status === "failed") {
    alerts.push(<Notice key="masses">{result.message}</Notice>);
    if (betterLift && !isLocked(draft, LIFT_ID))
      alerts.push(
        <Todo
          key="better-lift"
          action={`Use ${betterLift.system.name}`}
          onAction={() => write({ [LIFT_ID]: betterLift.system.id })}
        >
          Change the lift motors to fix this. With {betterLift.system.name} the
          takeoff mass is {toText(betterLift.takeoffKg, 2)} kg and the rotors
          give {toText(betterLift.ratio, 1)} times that on the bench. You can
          also choose another set under Lift motors.
        </Todo>
      );
  } else if (result.status !== "ok")
    alerts.push(
      <Todo key="masses">
        <details>
          <summary className="cursor-pointer">
            Masses wait for other entries
          </summary>
          <CalculationGate result={result} />
        </details>
      </Todo>
    );

  const total =
    parts.length > 0 && parts.every(({ kg }) => kg !== null)
      ? parts.reduce((sum, { kg }) => sum + kg!, 0)
      : null;
  const aft = (point: (typeof cgs)[number]) =>
    point && `${toText(point[0] * 1000, 1)} mm aft`;

  const drawable =
    Boolean(selected && geometry.wing) && geometry.thickness !== null;
  const shownParts = partsIn(section);
  const place =
    selected && shownParts.includes(selected) ? (
      <PanelSection title={selected.name}>
        <PartPosition part={selected} geometry={geometry} write={write} />
        <PartSize part={selected} write={write} />
        {selected.id === "battery" ? (
          <label className="mt-2 flex items-center gap-2">
            <input
              type="checkbox"
              className="accent-ink"
              checked={rail}
              onChange={(event) => setRail(event.target.checked)}
            />
            Drag the battery fore and aft only
          </label>
        ) : null}
      </PanelSection>
    ) : null;

  const panels: Record<Section, ReactNode> = {
    motors: (
      <>
        <Segmented
          field={CRUISE_POWER}
          value={readChoice(draft, PROPULSION_TYPE)}
          refusal={(value) => ruledOut(draft, PROPULSION_TYPE.id, value)}
          onChange={(value) => write({ [PROPULSION_TYPE.id]: value })}
        />
        <PanelSection title="Motors" hint={MASS_HINT}>
          {lifted ? (
            <>
              <p className="m-0 mb-2 flex items-center justify-between gap-3 text-copy">
                Lifts with
                <Link
                  className="text-ink underline"
                  to={`/drones/${study.id}/layout`}
                >
                  {optionLabel(LIFT, readChoice(draft, LIFT))}
                </Link>
              </p>
              <p className="m-0 mb-2 flex items-center justify-between gap-3 text-copy">
                Lift motor layout
                <Link
                  className="text-ink underline"
                  to={`/drones/${study.id}/layout`}
                >
                  {optionLabel(LIFT_LAYOUT, readChoice(draft, LIFT_LAYOUT))}
                </Link>
              </p>
            </>
          ) : (
            <MotorCards
              busy={changing}
              onChoose={(count) => void changeMotors(count)}
            />
          )}
          <div className="mt-3 border-t border-studio-fill pt-2.5">
            <dl className="m-0 flex flex-col gap-1 text-copy [&>div]:flex [&>div]:items-baseline [&>div]:justify-between [&>div]:gap-3 [&_dd]:m-0 [&_dd]:text-right [&_dt]:text-ink-muted">
              {mtowRow}
              {ok && ok.loadedKg > ok.takeoffKg + 1e-6 ? (
                <div>
                  <dt>Max loaded mass</dt>
                  <dd className="font-semibold text-ink">
                    {toText(ok.loadedKg, 2)} kg
                  </dd>
                </div>
              ) : null}
            </dl>
            {mtowNote ? (
              <p className="m-0 mt-1 text-small text-ink-muted">{mtowNote}</p>
            ) : null}
          </div>
          <div className="mt-3">
            {lifted ? (
              <LiftPicker
                draft={draft}
                flightDraft={flightDraft}
                result={ok}
                write={write}
              />
            ) : null}
            {petrol ? (
              <EnginePicker
                draft={draft}
                flightDraft={flightDraft}
                result={ok}
                write={write}
                onMount={(mount) =>
                  update((current) => ({
                    ...current,
                    draft: changeEngineMount(current.draft, mount),
                  }))
                }
              />
            ) : (
              <HardwarePicker
                draft={draft}
                flightDraft={flightDraft}
                result={ok}
                write={write}
              />
            )}
          </div>
        </PanelSection>
        {petrol
          ? [ENGINE_INSTALL_KG, BSFC_G_KWH, USABLE_SHARE].map((field) => (
              <EntryRow key={field.id} field={field} />
            ))
          : null}
        {place}
      </>
    ),
    vtol: lifted ? (
      <VtolLayoutPanel
        geometry={geometry}
        parts={parts}
        cg={cg}
        massKg={total}
        busy={changing}
        onChooseMotors={(count) => void changeMotors(count)}
        write={write}
        resetPositions={(keys) =>
          update((current) => ({
            ...current,
            draft: keys.reduce(clearChoice, current.draft),
          }))
        }
      />
    ) : null,
    battery: (
      <>
        {place}
        <PanelSection>
          <p className="m-0 mb-2 text-small text-ink-muted">
            {petrol
              ? "The battery feeds the lift rotors and the electronics. The engine burns the fuel."
              : "The battery is part of the power system."}
          </p>
          <Button onClick={() => open("motors")}>
            {petrol ? "Choose the battery" : "Choose a power system"}
          </Button>
        </PanelSection>
      </>
    ),
    payload: shownParts.length ? (
      <>
        <PanelSection title="Payload">
          <label className="flex items-center justify-between gap-3 py-1">
            Drawn as
            <select
              className={SELECT}
              value={draft.choices.payloadShape ?? "cargo"}
              onChange={(event) => write({ payloadShape: event.target.value })}
            >
              <option value="cargo">Cargo</option>
              <option value="camera">Camera</option>
            </select>
          </label>
          <p className="m-0 flex items-center justify-between gap-3 py-1">
            Carried
            <Link className="underline" to={`/drones/${study.id}/payload`}>
              {optionLabel(MOUNT, readChoice(draft, MOUNT))}
            </Link>
          </p>
        </PanelSection>
        {place}
      </>
    ) : (
      <PanelSection title="Payload">
        <p className="m-0 mb-2.5">This aircraft carries no payload.</p>
        <ButtonLink to={`/drones/${study.id}/payload`}>Go to Payload</ButtonLink>
      </PanelSection>
    ),
    electronics: (
      <>
        <PanelSection title="Electronics">
          {optionalParts.map((part) => (
            <label
              key={part}
              className="flex items-center justify-between gap-3 py-1.5"
            >
              {OPTIONAL_PARTS[part]}
              <input
                type="checkbox"
                className="accent-ink"
                checked={isFitted(draft, part)}
                disabled={isLocked(draft, fittedKey(part))}
                onChange={(event) => {
                  const { checked } = event.target;
                  write({ [fittedKey(part)]: checked ? "yes" : "no" });
                  setId(checked ? part : "computer");
                }}
              />
            </label>
          ))}
        </PanelSection>
        {place}
      </>
    ),
    booms: <BoomSize parts={parts} />,
    spar: <SparSize geometry={exact} cruise={cruise} />,
    ribs: <RibSize geometry={exact} parts={parts} />,
    balance: (
      <>
        <PanelSection title="Balance limits">
          <BalanceLimits
            loads={loads}
            geometry={exact}
            confirmed={confirmed}
            write={write}
          />
        </PanelSection>
        {place}
      </>
    ),
  };

  return (
    <StepFrame
      step="equipment"
      stacked
      title="Equipment"
      bleed={drawable}
      alerts={alerts.length ? alerts : null}
      summary={section === "balance" ? [
        {
          label: landing ? "Mass at landing" : "Mass at launch",
          value: total === null ? null : massLabel(total),
        },
        { label: "Balance at launch", value: aft(cgs[0]) },
        { label: "Balance at landing", value: aft(cgs[1]) },
      ] : []}
      rail={
        drawable && section === "balance" ? (
          <Segmented
            field={LOAD}
            value={landing ? "landing" : "launch"}
            onChange={(load) => setLanding(load === "landing")}
          />
        ) : null
      }
      after={drawable ? panels[section] : null}
    >
      {!drawable || !selected || geometry.wing === null ? (
        <Unavailable>
          <p className="m-0 mb-4">
            The equipment goes inside the airframe, so it needs the wing
            dimensions and section thickness first.
          </p>
          <ButtonLink to={`/drones/${study.id}/design`}>Go to Design</ButtonLink>
        </Unavailable>
      ) : (
        <>
          <Suspense fallback={null}>
            <AircraftScene
              geometry={geometry}
              parts={parts}
              view={view}
              {...shown}
              roomTop={ROOM_TOP}
              skin={skin}
              tubes={
                spar.status === "ok"
                  ? sparHalves(geometry.wing, spar.tube)
                  : undefined
              }
              ribs={ribs}
              material={draft.choices.material}
              selected={selected.id}
              tag={
                selected.kg === null
                  ? selected.name
                  : `${selected.name}, ${massLabel(selected.kg)}`
              }
              cg={cg}
              rail={rail}
              onSelect={select}
              onMove={(name, point) => {
                const moved = parts.find(({ id }) => id === name)!;
                write(placement(name, point, enteredAxes(moved)));
              }}
              fallback={
                <div className="flex h-full items-center px-4 lg:pl-[252px] lg:pr-[352px]">
                  <Unavailable>
                    This browser cannot draw in 3D. Choose a part in the list
                    to place it by number.
                  </Unavailable>
                </div>
              }
            />
          </Suspense>
          <div className="pointer-events-none absolute inset-x-3 bottom-3 top-3 z-10 flex flex-col items-end gap-2 lg:bottom-24 lg:left-[236px] lg:right-[336px] [&>*]:pointer-events-auto">
            <div className="max-w-full self-center overflow-x-auto">
              <ViewChoice
                label="Equipment sections"
                options={SECTIONS.filter(({ id: name }) =>
                  name === "booms" || name === "vtol" ? lifted : true
                )}
                value={section}
                onChange={open}
              />
            </div>
            <PartsLegend
              parts={parts}
              selected={selected.id}
              flagged={[...hits, ...crossing].flatMap(({ ids }) => ids)}
              cg={cg !== null}
              onSelect={select}
            />
          </div>
          <ViewBar>
            <ViewChoice
              label="View"
              options={VIEWS}
              value={view.name}
              onChange={(name) => setView({ name })}
            />
            <ViewToggles
              label="Shown on the drawing"
              options={[
                { id: "dimensions", label: "Dimensions", on: shown.dimensions },
                { id: "propellers", label: "Propellers", on: shown.propellers },
                ...(lifted
                  ? [{ id: "hover" as const, label: "Hover", on: shown.hover }]
                  : []),
              ]}
              onChange={(option, on) => setShown({ ...shown, [option]: on })}
            />
            <ViewChoice
              label="Shell"
              options={SKINS}
              value={skin}
              onChange={setSkin}
            />
          </ViewBar>
        </>
      )}
    </StepFrame>
  );
}
