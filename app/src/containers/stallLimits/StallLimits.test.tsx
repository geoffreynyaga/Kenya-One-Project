import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { Provider, createStore } from "jotai";

import type { CalculationClient } from "../../api/client";
import { setCalculationClient } from "../../api/client";
import type { StallLimit } from "../../api/stallLimits";
import {
  aspectRatioAtom,
  cd0Atom,
  clMaxAtom,
  mtowLbAtom,
  stallSpeedKcasAtom,
  wingLoadingOverrideAtom,
} from "../../domain/atoms";
import StallLimits from "./StallLimits";

/**
 * Plotly draws nothing in jsdom, so capture what it was handed. The axis
 * titles once went missing for a whole release because nothing looked at
 * these props, and the isobar names now live in them too.
 */
interface PlotProps {
  data: Array<Record<string, unknown>>;
  layout: Record<string, unknown>;
}
let plots: PlotProps[] = [];

vi.mock("plotly.js-basic-dist", () => ({ default: {} }));
vi.mock("react-plotly.js/factory", () => ({
  __esModule: true,
  default: () => (props: PlotProps) => {
    plots.push(props);
    return null;
  },
}));

/** The last drawing of the chart that has a line of this name. */
const plotWith = (name: string) => {
  const plot = plots.filter(({ data }) =>
    data.some((line) => line.name === name)
  );
  if (!plot.length) throw new Error(`no chart drew ${name}`);
  return plot[plot.length - 1];
};

const namesIn = ({ layout }: PlotProps) =>
  (layout.annotations as Array<{ text: string }>).map(({ text }) => text);

const heading = () => screen.getByRole("heading", { level: 1 });

const LIMITS: StallLimit[] = [
  {
    value: "light_sport",
    label: "Light-sport aircraft",
    limit_kcas: 45,
    speed: "VS1",
    derived_kcas: null,
    derived_basis: "",
    citation: "14 CFR 1.1",
    note: "Clean, without lift-enhancing devices.",
  },
  {
    value: "far25_transport",
    label: "Part 25 transport category",
    limit_kcas: null,
    speed: "",
    derived_kcas: 107,
    derived_basis: "Approach category C ends at 140 KCAS.",
    citation: "14 CFR Part 25",
    note: "No stall speed ceiling in the rule.",
  },
];

beforeEach(() => {
  window.localStorage.clear();
  plots = [];
});
afterEach(() => setCalculationClient(null));

/**
 * Renders the sheet with a wing loading and stall speed chosen so the
 * required CL max is a number the test can state by hand:
 *   CL max = (W/S) / q_stall, and q_stall = 1/2 rho0 (Vs * 1.688)^2.
 * At W/S = 20 and Vs = 61 KCAS, q_stall = 12.606 and CL max = 1.587.
 */
function renderSheet({
  clMax,
  stallSpeed = 61,
  store = createStore(),
}: {
  clMax: number;
  stallSpeed?: number;
  store?: ReturnType<typeof createStore>;
}) {
  setCalculationClient({
    stallLimits: () => Promise.resolve(LIMITS),
  } as unknown as CalculationClient);

  store.set(mtowLbAtom, 2000);
  store.set(aspectRatioAtom, 9);
  store.set(cd0Atom, 0.025);
  store.set(stallSpeedKcasAtom, stallSpeed);
  store.set(clMaxAtom, clMax);
  store.set(wingLoadingOverrideAtom, 20);

  const queries = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queries}>
      <Provider store={store}>
        <StallLimits />
      </Provider>
    </QueryClientProvider>
  );
}

const entry = (id: string) =>
  document.querySelector<HTMLInputElement>(`#${id}`)!;

describe("StallLimits", () => {
  it("reads the required CL max off the design wing loading", () => {
    renderSheet({ clMax: 1.8 });

    expect(
      screen.getByText("CL max needed", { selector: "dt" }).nextElementSibling
    ).toHaveTextContent("1.587");
  });

  it("says the wing can stall at its target when the design CL max is above", () => {
    renderSheet({ clMax: 1.8 });

    expect(heading()).toHaveTextContent("The wing can stall at 61 kt");
  });

  it("flags a wing loading that cannot make its own stall speed", () => {
    // 1.4 is under the 1.587 this wing loading asks for, which Gudmundsson
    // §3.2.2 says the constraint diagram alone cannot see.
    renderSheet({ clMax: 1.4 });

    expect(heading()).toHaveTextContent("The wing cannot stall at 61 kt");
  });

  it("names both regulatory limits, the scale and the target at the line ends", () => {
    renderSheet({ clMax: 1.8, stallSpeed: 72 });

    const names = namesIn(plotWith("Design CL max"));
    for (const name of [
      "45 kt, light sport limit",
      "50 kt",
      "55 kt",
      "60 kt",
      "61 kt, Part 23 limit",
      "65 kt",
      "70 kt",
      "72 kt",
      "Design CL max",
    ])
      expect(names).toContain(name);
  });

  it("keeps the regulatory name when the target sits on the limit", () => {
    renderSheet({ clMax: 1.8 });

    const names = namesIn(plotWith("Design CL max"));
    expect(names.filter((name) => name.startsWith("61 kt"))).toEqual([
      "61 kt, Part 23 limit",
    ]);
  });

  it("draws power for every phase on its own chart", () => {
    renderSheet({ clMax: 1.8 });

    const names = plotWith("Power chosen").data.map(({ name }) => name);
    expect(names).toEqual([
      "Level turn",
      "Rate of climb",
      "Cruise speed",
      "Ground run",
      "Service ceiling",
      "Power chosen",
      "Chosen wing loading",
    ]);
  });

  it("keeps the certification table shut until it is asked for", () => {
    const { container } = renderSheet({ clMax: 1.8 });

    expect(container.querySelector("details")).not.toHaveAttribute("open");
    expect(
      screen.getByText("Stall speed limits by certification basis")
    ).toBeInTheDocument();
  });

  it("says which certification basis each limit belongs to", async () => {
    renderSheet({ clMax: 1.8 });

    expect(
      await screen.findByText("Light-sport aircraft")
    ).toBeInTheDocument();
    expect(screen.getByText("45 kt VS1")).toBeInTheDocument();
    expect(screen.getByText("14 CFR 1.1")).toBeInTheDocument();
  });

  it("shows a rule that sets no ceiling as the implied speed, not as blank", async () => {
    renderSheet({ clMax: 1.8 });

    expect(
      await screen.findByText("Part 25 transport category")
    ).toBeInTheDocument();
    expect(screen.getByText("about 107 kt, implied")).toBeInTheDocument();
  });

  it("edits the two numbers the read depends on, and nothing else", () => {
    const { container } = renderSheet({ clMax: 1.8 });

    expect(container.querySelectorAll("input")).toHaveLength(2);
    expect(entry("stallSpeed")).toBeInTheDocument();
    expect(entry("wingLoading")).toBeInTheDocument();
  });

  it("writes the design wing loading to the atom Sheet 02 owns", () => {
    const store = createStore();
    renderSheet({ clMax: 1.8, store });

    const field = entry("wingLoading");
    fireEvent.change(field, { target: { value: "26" } });
    fireEvent.blur(field);

    expect(store.get(wingLoadingOverrideAtom)).toBe(26);
    // And the read-off follows it, which is the whole point of editing here.
    expect(screen.getByText(/^At 26 lb\/ft² it needs/)).toBeInTheDocument();
  });

  it("writes the stall speed to the atom Sheet 02 owns", () => {
    const store = createStore();
    renderSheet({ clMax: 1.8, store });

    const field = entry("stallSpeed");
    fireEvent.change(field, { target: { value: "55" } });
    fireEvent.blur(field);

    expect(store.get(stallSpeedKcasAtom)).toBe(55);
    expect(heading()).toHaveTextContent("stall at 55 kt");
  });

  it("never writes the achieved CL max — that is Sheet 07's to earn", () => {
    // Required CL max is the requirement this sheet produces. clMaxAtom is
    // what the wing actually reaches, and writing it here would close the
    // loop through stallLimitWingLoadingAtom.
    const store = createStore();
    renderSheet({ clMax: 1.8, store });

    const field = entry("wingLoading");
    fireEvent.change(field, { target: { value: "28" } });
    fireEvent.blur(field);

    expect(store.get(clMaxAtom)).toBe(1.8);
  });

  it("lets the wing loading go back to tracking the stall limit", () => {
    const store = createStore();
    renderSheet({ clMax: 1.8, store });

    const field = entry("wingLoading");
    fireEvent.change(field, { target: { value: "26" } });
    fireEvent.blur(field);
    fireEvent.click(screen.getByText(/^Go back to the stall limit/));

    expect(store.get(wingLoadingOverrideAtom)).toBeNull();
  });

  it("ignores an entry that is not a wing loading", () => {
    const store = createStore();
    renderSheet({ clMax: 1.8, store });

    const field = entry("wingLoading");
    fireEvent.change(field, { target: { value: "-4" } });
    fireEvent.blur(field);

    expect(store.get(wingLoadingOverrideAtom)).toBe(20);
  });
});
