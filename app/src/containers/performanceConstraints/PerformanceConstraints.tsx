import { useAtomValue } from "jotai";
import { useMemo } from "react";

import { SheetChart } from "../../components/chart/SheetChart";
import { DataTable } from "../../components/sheet/DataTable";
import { EntryRow, ResetButton } from "../../components/sheet/EntryRow";
import { Folded } from "../../components/sheet/Folded";
import { InputSection } from "../../components/sheet/InputSection";
import { Figure, Panel } from "../../components/sheet/Panel";
import { CarriedList } from "../../components/sheet/SheetEntry";
import { SheetFrame } from "../../components/sheet/SheetFrame";
import { ValueRow } from "../../components/sheet/ValueRow";
import {
  powerRequiredHpAtom,
  quantityStatusesAtom,
  wingAreaFt2Atom,
} from "../../domain/atoms";
import { FT2_PER_M2 } from "../../domain/constants";
import { usePersistentState } from "../../hooks/usePersistentState";
import { AeroClassTable } from "./AeroClassTable";
import {
  deriveMission,
  missionCurves,
  missionVerdict,
  type MissionConstraintKey,
  type MissionCurveField,
} from "./missionCompute";
import {
  carriedFields,
  derivedFields,
  requirementFields,
  type FieldSpec,
  type MissionField,
} from "./missionFields";
import { useMissionSheet } from "./usePerformanceSheet";

interface ViewState {
  openSections: string[];
}

const DEFAULT_VIEW: ViewState = { openSections: ["requirements"] };

const formatNumber = (value: number, digits = 2) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(value);

const CONDITION_FIELDS = carriedFields.filter(({ source }) => source === "seed");
const UPSTREAM_FIELDS = carriedFields.filter(({ source }) => source !== "seed");

/** The shared quantity behind each value another sheet owns. */
const QUANTITY_KEYS: Partial<Record<MissionField, string>> = {
  mtow: "mtowLb",
  cd0: "cd0",
  altitude: "cruiseAltitudeFt",
  aspectRatio: "aspectRatio",
  stallSpeed: "stallSpeedKcas",
};

/** How each phase is drawn, and where its three curves are kept. */
const PHASES: {
  key: MissionConstraintKey;
  name: string;
  dash?: "dash" | "dot" | "dashdot";
  thrust: MissionCurveField;
  altitude: MissionCurveField;
  seaLevel: MissionCurveField;
}[] = [
  { key: "turn", name: "Level turn", dash: "dash", thrust: "twTurn", altitude: "bhpTurn", seaLevel: "bhpTurnSeaLevel" },
  { key: "rateOfClimb", name: "Rate of climb", thrust: "twRateOfClimb", altitude: "bhpRateOfClimb", seaLevel: "bhpRateOfClimbSeaLevel" },
  { key: "groundRun", name: "Ground run", dash: "dashdot", thrust: "twGroundRun", altitude: "bhpGroundRun", seaLevel: "bhpGroundRunSeaLevel" },
  { key: "cruise", name: "Cruise speed", thrust: "twCruise", altitude: "bhpCruise", seaLevel: "bhpCruiseSeaLevel" },
  { key: "serviceCeiling", name: "Service ceiling", dash: "dot", thrust: "twServiceCeiling", altitude: "bhpServiceCeiling", seaLevel: "bhpServiceCeilingSeaLevel" },
];

const VERDICT_COLUMNS = [
  { id: "phase", header: "Phase" },
  { id: "thrust", header: "Thrust to weight" },
  { id: "power", header: "Power, hp" },
  { id: "margin", header: "Spare, hp" },
];

export default function PerformanceConstraints() {
  const { values, setField, commitField, numbers, reset } = useMissionSheet();
  const wingAreaFt2 = useAtomValue(wingAreaFt2Atom);
  const powerRequiredHp = useAtomValue(powerRequiredHpAtom);
  const statuses = useAtomValue(quantityStatusesAtom);
  const [view, setView] = usePersistentState<ViewState>(
    "kenya-one:mission:view",
    DEFAULT_VIEW
  );

  const derived = useMemo(() => deriveMission(numbers), [numbers]);
  const curves = useMemo(
    () => missionCurves(numbers, derived),
    [numbers, derived]
  );
  const desired = numbers.desiredWingLoading;
  const verdict = useMemo(
    () => missionVerdict(curves, desired, powerRequiredHp),
    [curves, desired, powerRequiredHp]
  );

  const x = curves.map((point) => point.wingLoading);
  const phaseLines = (field: "thrust" | "altitude" | "seaLevel") =>
    PHASES.map((phase) => ({
      name: phase.name,
      x,
      y: curves.map((point) => point[phase[field]]),
      dash: phase.key === verdict.bindingKey ? undefined : phase.dash,
      main: phase.key === verdict.bindingKey,
    }));
  const chosenPoint = (lines: { y: number[] }[]) => ({
    name: "Chosen wing loading",
    x: [desired, desired],
    y: [0, Math.max(...lines.flatMap(({ y }) => y))],
    marker: true,
  });
  const thrust = phaseLines("thrust");
  const altitude = phaseLines("altitude");
  const seaLevel = phaseLines("seaLevel");
  const stall = [
    { name: "5 kt slower", x, y: curves.map((p) => p.clStallMinus5), dash: "dot" as const },
    { name: `Stall at ${formatNumber(numbers.stallSpeedKcas, 0)} kt`, x, y: curves.map((p) => p.clStallBase), main: true },
    { name: "5 kt faster", x, y: curves.map((p) => p.clStallPlus5), dash: "dash" as const },
  ];

  const derivedValues: Partial<Record<MissionField, string>> = {
    oswaldEfficiency: derived.oswaldEfficiency.toFixed(4),
    inducedDragFactor: derived.inducedDragFactor.toFixed(5),
    sigma: derived.sigma.toFixed(4),
    sigmaServiceCeiling: derived.sigmaServiceCeiling.toFixed(4),
  };

  const toggle = (key: string, open: boolean) =>
    setView((current) =>
      current.openSections.includes(key) === open
        ? current
        : {
            openSections: open
              ? [...current.openSections, key]
              : current.openSections.filter((entry) => entry !== key),
          }
    );
  const section = (key: string) => ({
    open: view.openSections.includes(key),
    onToggle: (open: boolean) => toggle(key, open),
  });
  const entry = (spec: FieldSpec) => {
    const raw = values[spec.field];
    return (
      <EntryRow
        key={spec.field}
        id={spec.field}
        spec={spec}
        value={raw}
        error={
          raw.trim() === "" || !Number.isFinite(Number(raw))
            ? "Enter a number."
            : null
        }
        onChange={(next) => setField(spec.field, next)}
        onBlur={() => commitField(spec.field)}
      />
    );
  };

  const binding = verdict.bindingLabel ?? "Mission";
  const needed = `${formatNumber(verdict.bhpRequired ?? 0, 0)} hp`;
  const installed = `${formatNumber(verdict.bhpInstalled, 0)} hp`;

  return (
    <SheetFrame
      title={
        verdict.consistentWithSref
          ? `${binding} sets the power, at ${needed}`
          : `${binding} needs more power than you have`
      }
      note={
        verdict.consistentWithSref
          ? `The power chosen with the wing area is ${installed}, so every phase is covered.`
          : `It needs ${needed}, and the power chosen with the wing area is ${installed}. Lower the requirement, or choose another point on the Wing area sheet.`
      }
      results={[
        { label: "Power needed", value: needed, over: !verdict.consistentWithSref },
        { label: "Power chosen", value: installed },
        {
          label: "Wing area",
          value: `${formatNumber(wingAreaFt2 / FT2_PER_M2)} m²`,
        },
      ]}
      entries={
        <>
          <InputSection title="Requirements" {...section("requirements")}>
            {requirementFields.map(entry)}
          </InputSection>
          <InputSection title="Takeoff and cruise condition" {...section("condition")}>
            {CONDITION_FIELDS.map(entry)}
          </InputSection>
          <InputSection title="From other sheets" {...section("carried")}>
            <CarriedList
              prefix="mission"
              specs={UPSTREAM_FIELDS.map((spec) => {
                const key = QUANTITY_KEYS[spec.field];
                return {
                  ...spec,
                  value: formatNumber(Number(values[spec.field]), 4),
                  resolved: !key || statuses[key] === "confirmed",
                };
              })}
            />
          </InputSection>
          <ResetButton onClick={reset}>Reset mission entries</ResetButton>
        </>
      }
    >
      <Figure
        id="mission-power"
        title="Power each phase needs"
        body="Power each phase needs, converted to sea level, which is how engines are rated. A curve above the power line at the chosen wing loading means that phase cannot be flown."
      >
        <SheetChart
          label={`${binding} needs ${needed} at the chosen wing loading, against ${installed}.`}
          x="Wing loading, lb/ft²"
          y="Power at sea level, hp"
          height={380}
          lines={[
            ...seaLevel,
            {
              name: "Power chosen",
              x: [x[0], x[x.length - 1]],
              y: [powerRequiredHp, powerRequiredHp],
              limit: true,
            },
            chosenPoint(seaLevel),
          ]}
        />
      </Figure>

      <Panel flush title="Each phase at the chosen wing loading">
        <DataTable
          columns={VERDICT_COLUMNS}
          rows={verdict.rows.map((row) => ({
            id: row.key,
            chosen: row.key === verdict.bindingKey,
            cells: {
              phase: row.label,
              thrust: formatNumber(row.thrustToWeight, 3),
              power: formatNumber(row.bhpSeaLevel, 1),
              margin: (
                <span className={row.marginHp < 0 ? "text-accent-dark" : ""}>
                  {formatNumber(row.marginHp, 1)}
                </span>
              ),
            },
          }))}
        />
      </Panel>

      <div className="grid gap-6 2xl:grid-cols-2">
        <Figure
          id="mission-thrust"
          title="Thrust to weight each phase needs"
          body="A design meets every requirement when it sits above all five curves at the chosen wing loading."
          cite="Gudmundsson §3.2"
        >
          <SheetChart
            label="Thrust to weight each phase needs against wing loading."
            x="Wing loading, lb/ft²"
            y="Thrust to weight"
            lines={[...thrust, chosenPoint(thrust)]}
          />
        </Figure>
        <Figure
          id="mission-altitude"
          title="Power at the altitude flown"
          body="Power each phase needs where it is flown. The ceiling curve is at the service ceiling and the ground run at sea level, so compare them with an engine rating on the sea level chart instead."
        >
          <SheetChart
            label="Power each phase needs at its own altitude against wing loading."
            x="Wing loading, lb/ft²"
            y="Power, hp"
            lines={[...altitude, chosenPoint(altitude)]}
          />
        </Figure>
        <Figure
          id="mission-stall"
          title="Lift coefficient the stall speed needs"
          body="The lift coefficient the wing must reach to stall at the target speed, and at 5 kt either side of it. A design can meet every phase above and still stall too fast to certify."
          cite="Gudmundsson eq. (3-7)"
        >
          <SheetChart
            label="Lift coefficient needed for the stall speed against wing loading."
            x="Wing loading, lb/ft²"
            y="Lift coefficient"
            lines={[...stall, chosenPoint(stall)]}
          />
        </Figure>
        <Panel title="Calculated here" className="self-start">
          <dl className="m-0">
            {derivedFields.map((spec) => (
              <ValueRow
                key={spec.field}
                id={`derived-${spec.field}`}
                label={spec.label}
                value={derivedValues[spec.field]}
                hint={spec}
              />
            ))}
          </dl>
        </Panel>
      </div>

      <Folded title="Typical lift and drag by aircraft class">
        <AeroClassTable />
      </Folded>
    </SheetFrame>
  );
}
