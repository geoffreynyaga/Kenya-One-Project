import { useState } from "react";
import type { ReactNode } from "react";

import { CHOICE_OPTION, CHOICE_TRACK } from "../../components/choiceOption";
import { PAGE_FOCUS } from "../../components/pageButton";
import { DroneOutline } from "./DroneOutline";
import {
  DRONE_EXAMPLES,
  OVER_LIMIT,
  type Example,
  type Row,
} from "./exampleDrones";
import {
  TWIN_MISSION,
  twinEnvelope,
  twinPower,
  twinWeight,
} from "./exampleTwin";
import {
  TwinEnvelopeChart,
  TwinPowerChart,
  TwinWeightChart,
} from "./TwinCharts";

const count = (value: number, digits = 0) =>
  value
    .toLocaleString("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
    .replace("-", "−");
const pounds = (value: number) => `${count(value)} lb`;
const power = (value: number) => `${count(value)} hp`;
const speed = (value: number) => `${count(value, 1)} kt`;
const load = (value: number) => `${count(value, 2)} g`;

interface PictureExample extends Example {
  id: string;
  name: string;
  note: string;
  icon: ReactNode;
  picture: ReactNode;
}

const ICON = "block h-10 w-16";

function chartIcon(paths: ReactNode) {
  return (
    <svg
      viewBox="0 0 64 40"
      aria-hidden="true"
      className={ICON}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {paths}
    </svg>
  );
}

function twinExamples(): PictureExample[] {
  const { methods } = twinWeight();
  const weights = methods.map(({ weight }) => weight);
  const average = weights.reduce((sum, value) => sum + value) / weights.length;
  const chosen = methods.filter(({ name }) => name === "Raymer");
  const { needed, wingLoading } = twinPower();
  const { inputs, derived } = twinEnvelope();

  return [
    {
      id: "weight",
      name: "Weight",
      note: "Four methods",
      icon: chartIcon(
        <>
          <path d="M4 4V36H60M10 10C22 20 38 24 58 26" />
          <path d="M10 34 52 6" strokeDasharray="2 4" />
          <circle cx="29" cy="21.5" r="3" fill="currentColor" />
        </>
      ),
      picture: <TwinWeightChart />,
      totals: [
        ...chosen.map(({ name, weight }): Row => [name, pounds(weight)]),
        ["Average", pounds(average)],
        ["Spread", pounds(Math.max(...weights) - Math.min(...weights))],
      ],
      tabs: [
        {
          label: "Methods",
          rows: [...methods]
            .sort((a, b) => a.weight - b.weight)
            .map(({ name, weight }): Row => [name, pounds(weight)]),
        },
        {
          label: "Mission",
          rows: [
            ["Passengers", count(TWIN_MISSION.passengers)],
            ["Crew", count(TWIN_MISSION.crew)],
            ["Range", `${count(TWIN_MISSION.rangeKm)} km`],
            ["Altitude", `${count(TWIN_MISSION.altitudeFt)} ft`],
            ["Aspect ratio", count(TWIN_MISSION.aspectRatio, 1)],
            [
              "Propeller efficiency",
              count(TWIN_MISSION.propellerEfficiency, 2),
            ],
          ],
        },
      ],
    },
    {
      id: "power",
      name: "Power",
      note: "Five limits",
      icon: chartIcon(
        <>
          <path d="M4 4V36H60M9 8C14 24 30 24 58 18" />
          <path d="M38 4V36" strokeDasharray="4 4" />
          <circle cx="38" cy="21.5" r="3" fill="currentColor" />
        </>
      ),
      picture: <TwinPowerChart />,
      totals: [
        ["Wing loading", `${count(wingLoading, 2)} lb/ft²`],
        ["Power needed", power(needed.rateOfClimb)],
        ["Max lift needed", count(inputs.clMax, 1)],
      ],
      tabs: [
        {
          label: "Limits",
          rows: [
            ["Rate of climb", power(needed.rateOfClimb)],
            ["Level turn", power(needed.turn)],
            ["Takeoff run", power(needed.groundRun)],
            ["Service ceiling", power(needed.serviceCeiling)],
            ["Cruise speed", power(needed.cruise)],
          ],
        },
        {
          label: "Wing",
          rows: [
            ["Span", "13.67 m"],
            ["Root chord", "2.31 m"],
            ["Tip chord", "1.04 m"],
            ["Mean chord", "1.75 m"],
            ["Dihedral", "5°"],
            ["Incidence", "1.8°"],
            ["Twist", "−3.6°"],
            ["Section", "NACA 4412"],
          ],
        },
      ],
    },
    {
      id: "envelope",
      name: "Envelope",
      note: "Load and speed",
      icon: chartIcon(
        <path d="M4 26C18 25 24 18 32 7H58V34H26C20 28 12 27 4 26ZM4 26H60" />
      ),
      picture: <TwinEnvelopeChart />,
      totals: [
        ["Limit load", load(inputs.limitLoadFactor)],
        ["Ultimate load", load(derived.ultimateLoadFactor)],
        ["Corner speed", speed(derived.cornerSpeedKcas)],
      ],
      tabs: [
        {
          label: "Speeds",
          rows: [
            ["Stall", speed(inputs.stallSpeedKcas)],
            ["Inverted stall", speed(derived.invertedStallSpeedKcas)],
            ["Negative corner", speed(derived.negativeCornerSpeedKcas)],
            ["Corner", speed(derived.cornerSpeedKcas)],
            ["Cruise", speed(inputs.cruiseSpeedKcas)],
            ["Dive", speed(derived.diveSpeedKcas)],
          ],
        },
        {
          label: "Loads",
          rows: [
            ["FAR 23 floor", load(derived.minimumLimitLoadFactor)],
            ["Limit", load(inputs.limitLoadFactor)],
            ["Ultimate", load(derived.ultimateLoadFactor)],
            ["Landing", load(derived.landingLoadFactor)],
            ["Largest negative", load(derived.maxNegativeLoadFactor)],
          ],
        },
      ],
    },
  ];
}

const EXAMPLES: Record<"Drones" | "Light twin", PictureExample[]> = {
  Drones: DRONE_EXAMPLES.map((drone) => ({
    ...drone,
    icon: <DroneOutline shape={drone.id} className="block h-[41px] w-[70px]" />,
    picture: (
      <img
        src={drone.image}
        alt={drone.alt}
        width="1350"
        height="945"
        className="render-ground block aspect-[1350/945] w-full object-contain"
      />
    ),
  })),
  "Light twin": twinExamples(),
};

function Results({ example }: { example: PictureExample }) {
  const [tab, setTab] = useState(0);
  return (
    <aside
      aria-label="Results for this example"
      className="min-w-0 flex-[1_1_320px] rounded-lg bg-studio-panel p-5"
    >
      <dl className="m-0 grid gap-1.5 pb-[18px]">
        {example.totals.map(([label, value]) => (
          <div
            key={label}
            className="flex items-baseline justify-between gap-3 whitespace-nowrap"
          >
            <dt className="text-ink-muted">{label}</dt>
            <dd className="m-0 text-[20px] font-semibold tracking-[-0.01em]">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <div
        role="group"
        aria-label="Choose results"
        className={`flex gap-[3px] rounded-lg p-[3px] ${CHOICE_TRACK}`}
      >
        {example.tabs.map(({ label }, i) => (
          <button
            key={label}
            type="button"
            aria-pressed={tab === i}
            onClick={() => setTab(i)}
            className={`min-h-[44px] flex-1 rounded-md font-medium ${PAGE_FOCUS} ${CHOICE_OPTION}`}
          >
            {label}
          </button>
        ))}
      </div>
      <dl className="m-0 pt-2.5 text-[15px]">
        {example.tabs[tab].rows.map(([label, value, mark], i) => (
          <div
            // Two rotors can report the same quantity.
            key={`${label}-${i}`}
            className="flex items-center gap-2.5 border-b border-studio-fill py-[7px]"
          >
            {mark && mark !== OVER_LIMIT ? (
              <span
                aria-hidden="true"
                className="h-[9px] w-[9px] flex-none rounded-sm"
                style={{ background: mark }}
              />
            ) : null}
            <dt className="min-w-0 flex-1">{label}</dt>
            <dd
              className={`m-0 whitespace-nowrap font-semibold ${
                mark === OVER_LIMIT ? "text-accent-dark" : ""
              }`}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

export function Examples() {
  const [picked, setPicked] = useState(EXAMPLES.Drones[0]);
  const isDrone = EXAMPLES.Drones.includes(picked);
  return (
    <>
      <div className="flex flex-wrap gap-5">
        {Object.entries(EXAMPLES).map(([group, examples]) => (
          <div
            key={group}
            role="group"
            aria-label={group}
            className="min-w-0 flex-[1_1_420px]"
          >
            <h3 className="m-0 mb-2 text-[16px] font-semibold">{group}</h3>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100px,100%),1fr))] gap-1 rounded-lg bg-studio-trough p-1">
              {examples.map((example) => (
                <button
                  key={example.id}
                  type="button"
                  aria-pressed={picked === example}
                  onClick={() => setPicked(example)}
                  className={`flex flex-col gap-2 rounded-md px-3.5 pb-[11px] pt-3 text-left ${PAGE_FOCUS} ${
                    picked === example
                      ? "bg-white"
                      : "hover:bg-studio-panel active:bg-white"
                  }`}
                >
                  {example.icon}
                  <span className="grid leading-[1.3]">
                    <span className="font-semibold">{example.name}</span>
                    <span className="text-[14px] text-ink-muted">
                      {example.note}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-start gap-x-6 gap-y-4 pt-5">
        <div
          className={`min-w-0 flex-[999_1_560px] max-sm:basis-full ${
            isDrone ? "" : "rounded-lg bg-studio-panel p-6"
          }`}
        >
          {picked.picture}
        </div>
        <Results key={picked.id} example={picked} />
      </div>
    </>
  );
}
