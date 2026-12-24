/*
 * Takeoff weight for an unmanned aircraft by linear mass fractions (Gundlach
 * 2012, ch. 3), checked against Raymer's statistical empty weight.
 */
import { useQuery } from "@tanstack/react-query";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import type { ReactNode } from "react";

import { getCalculationClient } from "../../api/client";
import {
  UasEmptyWeightCheck,
  UasSizingError,
  UasSizingResult,
} from "../../api/uasSizing";
import { SheetChart } from "../../components/chart/SheetChart";
import { Blocked } from "../../components/sheet/Blocked";
import { Choice } from "../../components/sheet/Choice";
import { DataTable } from "../../components/sheet/DataTable";
import {
  CarriedRow,
  EntryRow,
  ResetButton,
} from "../../components/sheet/EntryRow";
import type { HintSpec } from "../../components/sheet/Hint";
import { InputSection } from "../../components/sheet/InputSection";
import { Figure, Notes, Panel } from "../../components/sheet/Panel";
import { QUIET_BUTTON } from "../../components/sheet/quietButton";
import { Attention, SheetFrame } from "../../components/sheet/SheetFrame";
import { ValueRow } from "../../components/sheet/ValueRow";
import {
  committedStagesAtom,
  cruiseFractionAtom,
  designRangeKmAtom,
  emptyWeightFractionAtom,
  fuelFractionAtom,
  mtowLbAtom,
  passengerCountAtom,
  pilotCountAtom,
} from "../../domain/atoms";
import { KG_PER_LB } from "../../domain/constants";
import {
  ENERGY_MODES,
  FIELDS,
  NumericField,
  OBJECTIVES,
  PROPULSION_MODES,
  PROPULSION_TYPES,
  seedOf,
} from "./uasFields";
import { SectionKey, SelectField, useUasSheet } from "./useUasSheet";

const KM_PER_NM = 1.852;

const nf = (value: number | null | undefined, digits = 2) => {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
};

const pounds = (value: number) => `${nf(value, 0)} lb`;

const FIELD_GROUPS: Record<SectionKey, NumericField[]> = {
  fixed: ["payloadLb", "avionicsLb", "otherLb"],
  fractions: ["structureFraction", "subsystemsFraction"],
  propulsion: [
    "propulsionFraction",
    "aircraftPowerToWeight",
    "aircraftThrustToWeight",
    "installFactor",
    "powerplantPowerToWeight",
    "powerplantThrustToWeight",
    "motorPowerToWeight",
    "controllerPowerToWeight",
    "propellerPowerToWeight",
    "fixedWeightLb",
    "fixedPowerHp",
    "fixedThrustLbf",
  ],
  energy: [
    "energyFraction",
    "rangeNm",
    "enduranceH",
    "airspeedKt",
    "liftToDrag",
    "bsfc",
    "propellerEfficiency",
    "tsfc",
    "specificEnergy",
    "batteryEfficiency",
    "usableFraction",
    "motorEfficiency",
    "controllerEfficiency",
    "gearboxEfficiency",
    "distributionEfficiency",
    "loadFactor",
  ],
  aero: ["wettedAspectRatio", "frictionOverSpan"],
};

const WEIGHT_COLUMNS = [
  { id: "group", header: "Part" },
  { id: "fraction", header: "Of takeoff weight" },
  { id: "lb", header: "lb" },
  { id: "kg", header: "kg" },
];

const EMPTY_FRACTION_HINT = {
  body: "Everything that is neither payload nor stored energy: structure, subsystems, propulsion, avionics and other fixed weight over takeoff weight. Later sheets use this fraction.",
  typical: "Fig. 3.2: 0.3 to 0.85 for fixed-wing unmanned aircraft.",
  tex: String.raw`MF_{Empty} = \frac{W_{TO} - W_{PL} - W_{Energy}}{W_{TO}}`,
  cite: "Gundlach Eq. 3.1",
};

/** What the `?` beside an entry says, and where its estimate came from. */
function entryHint(field: NumericField, estimate: boolean) {
  const spec = FIELDS[field];
  const seed = seedOf(field);
  const source =
    seed?.basis === "book"
      ? `The estimate is from ${seed.source}`
      : `No published source gives this estimate. ${seed?.source}`;
  return {
    ...spec,
    typical:
      estimate && seed
        ? [source, spec.typical].filter(Boolean).join(" ")
        : spec.typical,
  };
}

/** Which way the design sits against the statistics, and by how much. */
function describeCheck(check: UasEmptyWeightCheck): string {
  const points = (check.design_fraction - check.statistical_fraction) * 100;
  if (Math.abs(points) < 2.5) return "In line with similar aircraft.";
  return `${Math.abs(points).toFixed(0)} points ${
    points < 0 ? "lighter" : "heavier"
  } than similar aircraft.`;
}

export default function UasSizing() {
  const sheet = useUasSheet();
  const { values, fields, request } = sheet;

  const [carried, setCarried] = useAtom(mtowLbAtom);
  const setEmptyWeightFraction = useSetAtom(emptyWeightFractionAtom);
  const setFuelFraction = useSetAtom(fuelFractionAtom);
  const setCruiseFraction = useSetAtom(cruiseFractionAtom);
  const setDesignRange = useSetAtom(designRangeKmAtom);
  const setPassengerCount = useSetAtom(passengerCountAtom);
  const setPilotCount = useSetAtom(pilotCountAtom);
  const setCommitted = useSetAtom(committedStagesAtom);
  const committed = useAtomValue(committedStagesAtom).mtow;

  const query = useQuery({
    queryKey: ["uas-sizing", request],
    queryFn: () => getCalculationClient().uasSizing(request!),
    enabled: request !== null,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
  const result: UasSizingResult | undefined = request ? query.data : undefined;
  const hints = result && request ? derivedTex(request, result) : null;

  const isJet = values.propulsionType === "jet";
  const fuelled = values.propulsionType !== "battery";
  const energyName = fuelled ? "Fuel" : "Battery";

  const carryForward = () => {
    if (!result || !request) return;
    setCarried(result.weights.takeoff_lb);
    setEmptyWeightFraction(result.empty_weight_fraction);
    // Fuel is what the later sheets tank and burn; a battery is neither, and
    // an electric aircraft lands at the weight it took off at.
    setFuelFraction(fuelled ? result.energy_mass_fraction : 0);
    setCruiseFraction(fuelled ? 1 - result.energy_mass_fraction : 1);
    const { mission } = request.energy;
    if (mission) {
      let distanceNm: number | null | undefined = null;
      if (mission.objective === "range") {
        distanceNm = mission.range_nm;
      } else if (mission.airspeed_kt && mission.endurance_h) {
        distanceNm = mission.airspeed_kt * mission.endurance_h;
      }
      if (distanceNm) setDesignRange(distanceNm * KM_PER_NM);
    }
    // Nobody is aboard: the crewed sheets weigh people and their baggage.
    setPassengerCount(0);
    setPilotCount(0);
    setCommitted((current) => ({ ...current, mtow: true }));
  };

  const status = (field: NumericField) => sheet.statusOf(field);
  const entryRow = (field: NumericField) => {
    const estimate = status(field) === "provisional";
    return (
      <EntryRow
        key={field}
        id={`uas-${field}`}
        spec={entryHint(field, estimate)}
        value={values[field]}
        error={
          sheet.errors[field] ??
          (status(field) === "unresolved" ? "Enter a number." : null)
        }
        estimate={estimate}
        placeholder={FIELDS[field].optional ? "Not known" : undefined}
        onChange={(value) => sheet.setField(field, value)}
        onConfirm={() => sheet.confirm([field])}
      />
    );
  };
  const section = (key: SectionKey, title: string, choices?: ReactNode) => {
    const group = FIELD_GROUPS[key].filter((field) => fields.includes(field));
    const counts = sheet.countsIn(group);
    return (
      <InputSection
        open={sheet.openSections[key]}
        provisional={counts.provisional}
        title={title}
        unresolved={counts.unresolved}
        onToggle={(open) => sheet.toggleSection(key, open)}
      >
        {choices}
        {group.map(entryRow)}
      </InputSection>
    );
  };
  const select = (field: SelectField) => (value: string) =>
    sheet.setSelect(field, value);

  let problem = sheet.notice;
  if (query.error && request)
    problem =
      query.error instanceof UasSizingError
        ? query.error.message
        : "The weight could not be calculated. Change an entry to try again.";

  const differs = result && Math.abs(result.weights.takeoff_lb - carried) > 1;

  return (
    <SheetFrame
      title={
        result
          ? `Takeoff weight comes to ${pounds(result.weights.takeoff_lb)}`
          : "Takeoff weight"
      }
      note={
        result
          ? `Every extra pound carried adds ${nf(
              result.weight_escalation_factor,
              1
            )} lb to it.`
          : undefined
      }
      attention={
        result && (differs || !committed) ? (
          <Attention
            title={
              differs
                ? `Later sheets still use ${pounds(carried)}`
                : "Later sheets wait for this weight"
            }
            action={`Use ${pounds(result.weights.takeoff_lb)}`}
            onAction={carryForward}
          />
        ) : null
      }
      estimates={sheet.provisional.map((field) => ({
        label: FIELDS[field].label,
        confirm: () => sheet.confirm([field]),
      }))}
      results={[
        {
          label: "Takeoff weight",
          value: result ? `${nf(result.weights.takeoff_lb, 1)} lb` : null,
          hint: hints?.takeoff,
        },
        {
          label: isJet ? "Thrust needed" : "Power needed",
          value: result
            ? isJet
              ? `${nf(result.required_thrust_lbf, 1)} lbf`
              : `${nf(result.required_power_hp, 1)} hp`
            : null,
          hint: hints?.power,
        },
      ]}
      entries={
        <>
          {section("fixed", "Fixed weights")}
          {section("fractions", "Structure and subsystems")}
          {section(
            "propulsion",
            "Propulsion",
            <>
              <Choice
                label="Type"
                options={PROPULSION_TYPES}
                value={values.propulsionType}
                onChange={select("propulsionType")}
              />
              <Choice
                label="Weight from"
                options={PROPULSION_MODES}
                value={values.propulsionMode}
                onChange={select("propulsionMode")}
              />
            </>
          )}
          {section(
            "energy",
            `${energyName} and mission`,
            <>
              <Choice
                label={`${energyName} from`}
                options={ENERGY_MODES}
                value={values.energyMode}
                onChange={select("energyMode")}
              />
              {values.energyMode === "mission" ? (
                <Choice
                  label="Sized for"
                  options={OBJECTIVES}
                  value={values.objective}
                  onChange={select("objective")}
                />
              ) : null}
            </>
          )}
          <InputSection
            open={sheet.openSections.aero}
            title="Estimate lift to drag"
            onToggle={(open) => sheet.toggleSection("aero", open)}
          >
            {FIELD_GROUPS.aero.map(entryRow)}
            <CarriedRow
              id="uas-ldmax"
              spec={{
                label: "Best lift to drag",
                body: "The best lift to drag a wetted aspect ratio supports on the chosen Fig. 3.8 curve. It applies only if the aircraft flies at that point.",
                tex: String.raw`L/D_{Max} = \sqrt{\frac{\pi \cdot AR_{Wet}}{4 \cdot (C_f/e)}}`,
                texValues:
                  sheet.liftToDragEstimate !== null
                    ? String.raw`${nf(sheet.liftToDragEstimate, 1)} = \sqrt{\frac{\pi \cdot ${values.wettedAspectRatio}}{4 \cdot ${values.frictionOverSpan}}}`
                    : undefined,
                cite: "Gundlach Eq. 3.58",
              }}
              value={
                sheet.liftToDragEstimate === null
                  ? "Not known"
                  : nf(sheet.liftToDragEstimate, 1)
              }
            />
            <div className="px-5 py-1.5">
              <button
                className={QUIET_BUTTON}
                disabled={sheet.liftToDragEstimate === null}
                type="button"
                onClick={sheet.adoptLiftToDragEstimate}
              >
                Use as lift to drag
              </button>
            </div>
          </InputSection>
          <ResetButton onClick={sheet.reset}>Reset entries</ResetButton>
        </>
      }
    >
      {result ? (
        <UasResults
          result={result}
          energyName={energyName}
          hints={hints!}
        />
      ) : request && query.isFetching ? (
        <p className="m-0">Calculating…</p>
      ) : (
        <Blocked
          waiting={[
            ...sheet.unresolved,
            ...sheet.provisional,
            ...(Object.keys(sheet.errors) as NumericField[]),
          ].map((field) => ({ path: null, need: FIELDS[field].label }))}
          problems={problem ? [problem] : []}
        />
      )}
    </SheetFrame>
  );
}

function UasResults({
  result,
  energyName,
  hints,
}: {
  result: UasSizingResult;
  energyName: string;
  hints: DerivedHints;
}) {
  const { weights, empty_weight_check: check } = result;
  const limit = 1 - (result.scaling_fraction_sum - result.energy_mass_fraction);
  // Near the limit the weight has no bound, so the rest would lie flat.
  const plotted = result.sweep.filter(
    (point) => point.takeoff_lb <= 3 * weights.takeoff_lb
  );
  const highest = Math.max(
    weights.takeoff_lb,
    ...plotted.map((point) => point.takeoff_lb)
  );
  const parts: [name: string, lb: number, total?: boolean][] = [
    ["Payload", weights.payload_lb],
    ["Avionics", weights.avionics_lb],
    ["Other fixed weight", weights.other_lb],
    ["Structure", weights.structure_lb],
    ["Subsystems", weights.subsystems_lb],
    ["Propulsion", weights.propulsion_lb],
    [energyName, weights.energy_lb],
    ["Takeoff weight", weights.takeoff_lb, true],
    [`Empty, without payload or ${energyName.toLowerCase()}`, weights.empty_lb],
  ];

  return (
    <>
      <Figure
        id="uas-figure"
        title={`Takeoff weight by ${energyName.toLowerCase()} fraction`}
        body="Every other fraction is held. At the dashed line the fractions sum to one, and no weight closes."
        cite="Gundlach Eq. 3.18, Fig. 3.6"
      >
        <SheetChart
          label={`Takeoff weight against the ${energyName.toLowerCase()} share of it, with this design marked and the share past which no weight closes`}
          x={`${energyName} share of takeoff weight`}
          y="Takeoff weight, lb"
          lines={[
            {
              name: "",
              x: plotted.map((point) => point.energy_mass_fraction),
              y: plotted.map((point) => point.takeoff_lb),
              main: true,
            },
            {
              name: "No weight closes",
              x: [limit, limit],
              y: [0, highest],
              limit: true,
            },
          ]}
          points={[
            {
              name: "This design",
              x: result.energy_mass_fraction,
              y: weights.takeoff_lb,
              main: true,
            },
          ]}
        />
      </Figure>

      <Panel flush title="Weight of each part">
        <DataTable
          columns={WEIGHT_COLUMNS}
          rows={parts.map(([group, lb, total]) => ({
            id: group,
            chosen: total,
            cells: {
              group,
              fraction: `${nf((lb / weights.takeoff_lb) * 100, 1)}%`,
              lb: nf(lb, 1),
              kg: nf(lb * KG_PER_LB, 1),
            },
          }))}
        />
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Fractions of takeoff weight" className="self-start">
          <dl className="m-0">
            <ValueRow
              hint={hints.propulsion}
              id="uas-mf-prop"
              label="Propulsion"
              value={nf(result.propulsion_mass_fraction, 4)}
            />
            <ValueRow
              hint={hints.energy}
              id="uas-mf-energy"
              label={energyName}
              value={nf(result.energy_mass_fraction, 4)}
            />
            <ValueRow
              hint={EMPTY_FRACTION_HINT}
              id="uas-mf-empty"
              label="Empty"
              value={nf(result.empty_weight_fraction, 4)}
            />
            <ValueRow
              hint={hints.sum}
              id="uas-readout-sum"
              label="Everything that grows with the aircraft"
              value={nf(result.scaling_fraction_sum, 3)}
            />
            <ValueRow
              hint={hints.wef}
              id="uas-readout-wef"
              label="Weight added by each extra pound"
              value={`${nf(result.weight_escalation_factor, 2)} lb`}
            />
            {result.installed_power_to_weight !== null ? (
              <ValueRow
                hint={{
                  body: "Rated power of the chosen engine over the takeoff weight. Compare it with the power to weight you asked for.",
                  cite: "Gundlach Fig. 3.6",
                }}
                id="uas-installed-pw"
                label="Installed power to weight"
                value={`${nf(result.installed_power_to_weight, 4)} hp/lb`}
              />
            ) : null}
            {result.installed_thrust_to_weight !== null ? (
              <ValueRow
                hint={{
                  body: "Static thrust of the chosen engines over the takeoff weight. Compare it with the thrust to weight you asked for.",
                  cite: "Gundlach Fig. 3.6",
                }}
                id="uas-installed-tw"
                label="Installed thrust to weight"
                value={nf(result.installed_thrust_to_weight, 4)}
              />
            ) : null}
            {result.battery_mass_kg !== null ? (
              <>
                <ValueRow
                  hint={{
                    body: "The battery pack the fraction amounts to, as a mass.",
                    tex: String.raw`M_{Batt} = MF_{Batt} \cdot W_{TO} / g`,
                    cite: "Gundlach Eq. 3.48",
                  }}
                  id="uas-battery-mass"
                  label="Battery mass"
                  value={`${nf(result.battery_mass_kg, 3)} kg`}
                />
                <ValueRow
                  hint={{
                    body: "Energy the mission can draw from that pack, after heating losses and the permitted depth of discharge.",
                    tex: String.raw`Energy_{Batt} = E_{Spec} \cdot M_{Batt} \cdot \eta_{Batt} \cdot f_{Usable}`,
                    cite: "Gundlach Eq. 3.38",
                  }}
                  id="uas-usable-energy"
                  label="Usable energy"
                  value={`${nf(result.usable_energy_wh, 0)} Wh`}
                />
              </>
            ) : null}
          </dl>
        </Panel>

        {/* Raymer's own takeoff weight needs a crew, which this has not got. */}
        <Panel
          title="Empty weight of similar aircraft"
          className="self-start"
          hint={{
            body: "Raymer fitted empty weight against takeoff weight across each aircraft class, unmanned ones included. A design well under the curve claims a lighter airframe, propulsion and equipment than the aircraft it is compared with.",
            typical:
              "Gundlach Fig. 3.2 records 0.30 to 0.85 across fixed-wing unmanned aircraft.",
            tex: String.raw`W_e/W_0 = A \cdot W_0^{\,C}`,
            texValues: check
              ? String.raw`${nf(check.statistical_fraction, 3)} = ${check.a} \cdot ${nf(
                  weights.takeoff_lb,
                  0
                )}^{\,${check.c}}`
              : undefined,
            cite: "Raymer Table 3.1",
          }}
        >
          {check ? (
            <>
              <dl className="m-0">
                <ValueRow
                  id="uas-check-design"
                  label="This design"
                  value={nf(check.design_fraction, 3)}
                />
                <ValueRow
                  id="uas-check-statistical"
                  label="Similar aircraft"
                  value={nf(check.statistical_fraction, 3)}
                />
              </dl>
              <p className="m-0 mt-2">{describeCheck(check)}</p>
            </>
          ) : (
            <p className="m-0">There is no published figure for this class of aircraft.</p>
          )}
        </Panel>
      </div>

      <Notes
        idPrefix="uas"
        warnings={result.warnings.map((message) => ({
          key: message,
          severity: "check",
          message,
        }))}
      />
    </>
  );
}

type DerivedHints = Record<
  "takeoff" | "wef" | "sum" | "power" | "propulsion" | "energy",
  Omit<HintSpec, "label">
>;

/** The derived readouts' formulae, symbolic and with this solve's numbers in. */
function derivedTex(
  request: NonNullable<ReturnType<typeof useUasSheet>["request"]>,
  result: UasSizingResult
): DerivedHints {
  const f = (v: number | null | undefined, d = 3) => nf(v, d);
  const { propulsion, energy } = request;
  const jet = propulsion.type === "jet";

  let propulsionTex: string;
  let propulsionValues: string;
  if (propulsion.fixed_weight_lb != null) {
    propulsionTex = String.raw`MF_{Prop} = 0,\quad W_{Propulsion} \to \text{fixed}`;
    propulsionValues = String.raw`W_{Propulsion} = ${f(propulsion.fixed_weight_lb, 1)}\ \text{lb}`;
  } else if (propulsion.mass_fraction != null) {
    propulsionTex = String.raw`MF_{Prop} = W_{Prop} / W_{TO}`;
    propulsionValues = String.raw`MF_{Prop} = ${f(propulsion.mass_fraction, 4)}`;
  } else if (jet) {
    propulsionTex = String.raw`MF_{Prop} = f_{Install} \cdot \frac{(T/W_{TO})_{Aircraft}}{T/W_{Powerplant}}`;
    propulsionValues = String.raw`${f(result.propulsion_mass_fraction, 4)} = ${f(propulsion.install_factor, 2)} \cdot \frac{${f(propulsion.aircraft_thrust_to_weight, 3)}}{${f(propulsion.powerplant_thrust_to_weight, 2)}}`;
  } else {
    const terms = [
      propulsion.powerplant_power_to_weight,
      propulsion.motor_power_to_weight,
      propulsion.controller_power_to_weight,
      propulsion.propeller_power_to_weight,
    ].filter((v): v is number => v != null);
    propulsionTex = String.raw`MF_{Prop} = f_{Install} \cdot (P/W_{TO})_{Aircraft} \cdot \sum_i \frac{1}{(P/W)_i}`;
    propulsionValues = String.raw`${f(result.propulsion_mass_fraction, 4)} = ${f(propulsion.install_factor, 2)} \cdot ${f(propulsion.aircraft_power_to_weight, 3)} \cdot \left(${terms.map((t) => String.raw`\frac{1}{${f(t, 2)}}`).join(" + ")}\right)`;
  }

  let energyTex: string;
  let energyValues: string;
  const m = energy.mission;
  if (energy.mass_fraction != null || !m) {
    energyTex = String.raw`MF_{Energy} = W_{Energy} / W_{TO}`;
    energyValues = String.raw`MF_{Energy} = ${f(result.energy_mass_fraction, 4)}`;
  } else if (energy.fuel) {
    const distance = m.objective === "range" ? m.range_nm : (m.endurance_h ?? 0) * (m.airspeed_kt ?? 0);
    energyTex =
      m.objective === "range"
        ? String.raw`MF_{Fuel} = 1 - \exp\left(\frac{-R \cdot BSFC \cdot f_{Load} / 325.87}{L/D \cdot \eta_p}\right)`
        : String.raw`MF_{Fuel} = 1 - \exp\left(\frac{-E \cdot V \cdot BSFC \cdot f_{Load} / 325.87}{L/D \cdot \eta_p}\right)`;
    energyValues = String.raw`${f(result.energy_mass_fraction, 4)} = 1 - \exp\left(\frac{-${f(distance, 0)} \cdot ${f(energy.fuel.bsfc_lb_per_hp_h, 2)} \cdot ${f(m.load_factor, 2)} / 325.87}{${f(m.lift_to_drag, 1)} \cdot ${f(energy.fuel.propeller_efficiency, 2)}}\right)`;
  } else if (energy.jet) {
    const hours = m.objective === "range" ? (m.range_nm ?? 0) / (m.airspeed_kt ?? 1) : m.endurance_h;
    energyTex =
      m.objective === "range"
        ? String.raw`MF_{Fuel} = 1 - \exp\left(\frac{-R \cdot TSFC \cdot f_{Load}}{V \cdot L/D}\right)`
        : String.raw`MF_{Fuel} = 1 - \exp\left(\frac{-E \cdot TSFC \cdot f_{Load}}{L/D}\right)`;
    energyValues = String.raw`${f(result.energy_mass_fraction, 4)} = 1 - \exp\left(\frac{-${f(hours, 2)}\ \text{h} \cdot ${f(energy.jet.tsfc_per_h, 2)} \cdot ${f(m.load_factor, 2)}}{${f(m.lift_to_drag, 1)}}\right)`;
  } else {
    const b = energy.battery!;
    const eta = b.propeller_efficiency * (b.gearbox_efficiency ?? 1) * b.motor_efficiency * b.controller_efficiency * (b.distribution_efficiency ?? 1);
    const distanceM = m.objective === "range" ? (m.range_nm ?? 0) * 1852 : (m.endurance_h ?? 0) * 3600 * (m.airspeed_kt ?? 0) * (1852 / 3600);
    energyTex =
      m.objective === "range"
        ? String.raw`MF_{Batt} = \frac{R \cdot g}{E_{Spec} \cdot \prod\eta \cdot \eta_{Batt} \cdot f_{Usable} \cdot L/D}`
        : String.raw`MF_{Batt} = \frac{E \cdot V \cdot g}{E_{Spec} \cdot \prod\eta \cdot \eta_{Batt} \cdot f_{Usable} \cdot L/D}`;
    energyValues = String.raw`${f(result.energy_mass_fraction, 4)} = \frac{${f(distanceM, 0)}\ \text{m} \cdot 9.807}{${f(b.specific_energy_wh_per_kg * 3600, 0)} \cdot ${f(eta, 3)} \cdot ${f(b.battery_efficiency, 2)} \cdot ${f(b.usable_fraction, 2)} \cdot ${f(m.lift_to_drag, 1)}}`;
  }

  return {
    takeoff: {
      body: "The fixed weights over what is left once every fraction that scales with the aircraft has been taken out. A hyperbola in the fractions: it has no answer once they sum to one.",
      tex: String.raw`W_{TO} = \frac{W_{PL} + W_{Avion} + W_{Other}}{1 - (MF_{Struct} + MF_{Subs} + MF_{Prop} + MF_{Energy})}`,
      texValues: String.raw`${f(result.weights.takeoff_lb, 1)} = \frac{${f(result.fixed_weight_lb, 1)}}{1 - ${f(result.scaling_fraction_sum, 4)}}`,
      cite: "Gundlach Eq. 3.18",
    },
    wef: {
      body: "Pounds of takeoff weight every extra pound of fixed weight costs. The book puts the limit a program can live with at 8–10.",
      tex: String.raw`WEF = \frac{1}{1 - (MF_{Struct} + MF_{Subs} + MF_{Prop} + MF_{Energy})}`,
      texValues: String.raw`${f(result.weight_escalation_factor, 2)} = \frac{1}{1 - ${f(result.scaling_fraction_sum, 4)}}`,
      cite: "Gundlach Eq. 3.19",
    },
    sum: {
      body: "The share of the aircraft that scales with itself. Feasible design space lies strictly between zero and one.",
      tex: String.raw`\sum MF = MF_{Struct} + MF_{Subs} + MF_{Prop} + MF_{Energy}`,
      texValues: String.raw`${f(result.scaling_fraction_sum, 4)} = ${f(result.structure_mass_fraction, 3)} + ${f(result.subsystems_mass_fraction, 3)} + ${f(result.propulsion_mass_fraction, 4)} + ${f(result.energy_mass_fraction, 4)}`,
      cite: "Gundlach Eq. 3.18",
    },
    power: {
      body: jet
        ? "Sea-level static thrust the solved weight asks of the engines."
        : "Sea-level uninstalled shaft power the solved weight asks of the engine — the rating to shop for.",
      tex: jet
        ? String.raw`T = W_{TO} \cdot (T/W_{TO})_{Aircraft}`
        : String.raw`P = W_{TO} \cdot (P/W_{TO})_{Aircraft}`,
      texValues: jet
        ? String.raw`${f(result.required_thrust_lbf, 1)} = ${f(result.weights.takeoff_lb, 1)} \cdot ${f(propulsion.aircraft_thrust_to_weight, 3)}`
        : String.raw`${f(result.required_power_hp, 1)} = ${f(result.weights.takeoff_lb, 1)} \cdot ${f(propulsion.aircraft_power_to_weight, 3)}`,
      cite: "Gundlach Example 3.1",
    },
    propulsion: {
      body: "Propulsion group over takeoff weight. Component weights add, each being the aircraft's power over that component's specific power; the printed Eq. 3.6 sums the ratios instead, which only agrees when one component carries everything.",
      tex: propulsionTex,
      texValues: propulsionValues,
      cite: "Gundlach Eq. 3.6, 3.7, 3.9",
    },
    energy: {
      body: energy.battery
        ? "Battery over takeoff weight, worked in SI as the book insists: specific energy is per kilogram of mass, so the weight fraction divides by g."
        : "Fuel burned in the sizing segment over takeoff weight, from the Breguet form solved for the fraction.",
      tex: energyTex,
      texValues: energyValues,
      cite: energy.battery ? "Gundlach Eq. 3.52, 3.54" : "Gundlach Eq. 3.25, 3.27, 3.33, 3.35",
    },
  };
}
