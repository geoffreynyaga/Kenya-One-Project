import {
  SheetFrame,
  type SheetResult,
} from "../../components/sheet/SheetFrame";
import { crewedPropulsionAtom } from "../../domain/atoms";
import {
  electricWeight,
  electricConstraints,
  electricRange,
  electricMassSchema,
  electricConstraintSchema,
  electricCruiseSchema,
  type ElectricRequest,
} from "../../domain/crewedElectric";
import { useAtom } from "jotai";
import { EntryRow } from "../../components/sheet/EntryRow";
import { Blocked } from "../../components/sheet/Blocked";

type Stage = "mtow" | "sref" | "performance/range";
type Key = keyof ElectricRequest;
const fields: Record<Key, [Stage, string, string, string]> = {
  emptyKg: [
    "mtow",
    "Dry empty mass",
    "kg",
    "Include motors and controllers. Exclude the battery, occupants and baggage.",
  ],
  payloadKg: [
    "mtow",
    "Occupants and payload",
    "kg",
    "Include crew, passengers, baggage and cargo.",
  ],
  batteryKg: [
    "mtow",
    "Battery mass",
    "kg",
    "Installed pack mass including the enclosure.",
  ],
  specificWhKg: [
    "mtow",
    "Specific energy",
    "Wh/kg",
    "Use pack energy divided by installed pack mass.",
  ],
  usableFraction: [
    "mtow",
    "Usable fraction",
    "",
    "Share available for cruise after other flight phases and reserves. Enter a fraction above zero and at most one.",
  ],
  drivetrainEfficiency: [
    "mtow",
    "Drivetrain efficiency",
    "",
    "Fraction of usable battery energy delivered to the shaft, above zero and at most one.",
  ],
  stallKcas: [
    "sref",
    "Stall speed",
    "KCAS",
    "Maximum acceptable calibrated stall speed.",
  ],
  clMax: [
    "sref",
    "Maximum lift coefficient",
    "",
    "Use the wing coefficient in the stall configuration.",
  ],
  continuousKw: [
    "sref",
    "Continuous pack power",
    "kW",
    "Electrical power the pack and controller can deliver continuously.",
  ],
  speedKtas: [
    "performance/range",
    "Cruise speed",
    "KTAS",
    "True airspeed in steady level flight.",
  ],
  shaftPowerFtLbS: [
    "performance/range",
    "Cruise shaft power",
    "ft·lb/s",
    "Power needed at the shaft for level flight at the selected speed. Include propeller losses.",
  ],
};

export function PropulsionChoice() {
  const [draft, set] = useAtom(crewedPropulsionAtom);
  return (
    <label className="flex items-center justify-between px-5 py-3 text-copy">
      Propulsion
      <select
        className="rounded-md bg-studio-fill p-2"
        value={draft.electric ? "electric" : "fuel"}
        onChange={(e) =>
          set({ ...draft, electric: e.target.value === "electric" })
        }
      >
        <option value="fuel">Fuel</option>
        <option value="electric">Electric</option>
      </select>
    </label>
  );
}

export function ElectricSizing({ stage }: { stage: Stage }) {
  const [draft, set] = useAtom(crewedPropulsionAtom);
  const schema = {
    mtow: electricMassSchema,
    sref: electricConstraintSchema,
    "performance/range": electricCruiseSchema,
  }[stage];
  const keys = Object.keys(schema.shape) as Key[];
  const input = Object.fromEntries(
    keys.map((k) => [
      k,
      draft.fields[k]?.trim() ? Number(draft.fields[k]) : undefined,
    ])
  );
  const missing = keys.filter(
    (k) => !electricCruiseSchema.shape[k].safeParse(input[k]).success
  );
  const waiting = missing.map((k) => ({
    path: fields[k][0] === stage ? null : fields[k][0],
    need: fields[k][1],
  }));
  const results: SheetResult[] = [];
  const add = (label: string, value: number, unit: string, formula: string) =>
    results.push({
      label,
      value:
        value.toLocaleString("en-US", { maximumFractionDigits: 2 }) +
        " " +
        unit,
      hint: {
        body: label + " for the electric design.",
        formula,
        cite: "Gudmundsson (2013), Chapters 3 and 20",
      },
    });
  let problem = "";
  if (!missing.length) {
    const weight = electricWeight(electricMassSchema.parse(input));
    add("Takeoff mass", weight.mtowKg, "kg", "Dry mass + payload + battery");
    add(
      "Usable battery energy",
      weight.usableWh / 1000,
      "kWh",
      "Battery mass × specific energy × usable fraction"
    );
    if (stage === "mtow")
      add(
        "Battery share",
        100 * weight.batteryFraction,
        "%",
        "100 × battery mass / takeoff mass"
      );
    else {
      const design = electricConstraints(electricConstraintSchema.parse(input));
      add(
        "Minimum wing area",
        design.minWingAreaFt2,
        "ft²",
        "2W / (ρ₀ Vₛ² CLmax)"
      );
      add(
        "Continuous shaft power",
        design.shaftKw,
        "kW",
        "Pack power × drivetrain efficiency"
      );
      if (stage === "sref")
        add(
          "Power loading",
          design.powerLoadingKgKw,
          "kg/kW",
          "Takeoff mass / continuous shaft power"
        );
      else {
        const cruise = electricRange(electricCruiseSchema.parse(input));
        if (!cruise)
          problem =
            "Cruise needs more than the continuous shaft power. Check the pack rating on Wing area or reduce the cruise requirement.";
        else {
          add(
            "Cruise endurance",
            cruise.enduranceH,
            "h",
            "Usable energy × drivetrain efficiency / shaft power"
          );
          add(
            "Cruise range",
            cruise.rangeNm,
            "nm",
            "True airspeed × endurance"
          );
        }
      }
    }
  }
  const title = {
    mtow: "Electric takeoff mass",
    sref: "Electric wing area and power",
    "performance/range": "Electric range and endurance",
  }[stage];
  return (
    <SheetFrame
      title={title}
      note="Battery mass stays constant in flight. Usable energy excludes reserves and energy for other flight phases."
      results={results}
      entries={
        <>
          {stage === "mtow" && <PropulsionChoice />}
          {keys
            .filter((k) => fields[k][0] === stage)
            .map((k) => {
              const [, label, unit, body] = fields[k];
              const message = draft.fields[k]?.trim()
                ? "Check the value and units."
                : "Enter a value.";
              return (
                <EntryRow
                  key={k}
                  id={"electric-" + k}
                  spec={{ label, unit, body }}
                  value={draft.fields[k] ?? ""}
                  error={missing.includes(k) ? message : null}
                  onChange={(v) =>
                    set({ ...draft, fields: { ...draft.fields, [k]: v } })
                  }
                />
              );
            })}
        </>
      }
    >
      {missing.length || problem ? (
        <Blocked waiting={waiting} problems={problem ? [problem] : []} />
      ) : (
        <p className="text-copy text-ink-body">
          {
            {
              mtow: "Continue to Wing area to size the wing and check power.",
              sref: "The stall limit sets the minimum area. Continue to Range and endurance with the required cruise shaft power.",
              "performance/range":
                "This estimate assumes steady level flight at the entered shaft power.",
            }[stage]
          }
        </p>
      )}
    </SheetFrame>
  );
}
