import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { setCalculationClient } from "../../api/client";
import { localCalculationClient } from "../../api/localCalculationClient";
import type {
  SrefEngineSpec,
  SrefSizingRequest,
  SrefSizingResult,
} from "../../api/srefDesign";
import SrefDesign, {
  SREF_FIELD_QUANTITY_KEYS,
  SREF_QUANTITY_KEYS,
  SREF_UPSTREAM_QUANTITY_KEYS,
} from "./SrefDesign";
import {
  cruiseFractionAtom,
  propEfficiencyTakeoffAtom,
  quantityStatusesAtom,
} from "../../domain/atoms";

vi.mock("plotly.js-basic-dist", () => ({ default: {} }));
vi.mock("react-plotly.js/factory", () => ({
  __esModule: true,
  default: () => () => null,
}));

const result: SrefSizingResult = {
  atmosphere: {
    rho_altitude_slug_per_ft3: 0.0017560746,
    sigma: 0.7384670288,
    rho_ceiling_slug_per_ft3: 0.0013552151,
    sigma_ceiling: 0.5698970127,
  },
  stall_limit_wing_loading: 22.691275793164802,
  weight_start_cruise_lb: 5561.01,
  weight_end_cruise_lb: 5142.31867529277,
  weight_average_cruise_lb: 5351.664337646385,
  induced_drag_factor: 0.054006965223581664,
  // The workbook's own sweep either side of the stall limit, so the binding
  // constraint in these tests is the one the real sheet reports.
  curves: [
    { wing_loading: 20, wp_vmax: 10.670738984542657, wp_takeoff: 10.591090504674812, wp_climb: 10.453481679267414, wp_ceiling: 14.50232001975658 },
    { wing_loading: 22, wp_vmax: 11.401, wp_takeoff: 9.874, wp_climb: 10.315, wp_ceiling: 13.899 },
    { wing_loading: 24, wp_vmax: 12.058, wp_takeoff: 9.248, wp_climb: 10.185, wp_ceiling: 13.367 },
  ],
  sizing: {
    wing_area_ft2: 257.802,
    wing_area_m2: 23.951178858082848,
    power_required_hp: 508.69565217391306,
    power_per_engine_hp: 254.34782608695653,
    total_horsepower_hp: 508.69565217391306,
    cruise_cl: 0.4233293675295598,
  },
};

const engines: SrefEngineSpec[] = [
  {
    number: 4,
    family: "Lycoming",
    name: "IO-540-D",
    hp: 260,
    rpm: 2700,
    compression_ratio: "8.50:1",
    tbo_hours: 2000,
    weight_lb: 412,
    fuel_grade: null,
    engine_type: "piston",
    thrust_lbf: null,
  },
  {
    number: 24,
    family: "Pratt & Whitney Canada",
    name: "PT6A-67AG",
    hp: 1200,
    rpm: 2200,
    compression_ratio: "n/a",
    tbo_hours: 7000,
    weight_lb: 490,
    fuel_grade: "Jet A",
    engine_type: "turboprop",
    thrust_lbf: null,
  },
  {
    number: 26,
    family: "Williams",
    name: "FJ44-4A",
    hp: 0,
    rpm: 0,
    compression_ratio: "n/a",
    tbo_hours: 5000,
    weight_lb: 672,
    fuel_grade: "Jet A",
    engine_type: "turbofan",
    thrust_lbf: 3600,
  },
];

const fetchSrefSizingMock =
  vi.fn<(request: SrefSizingRequest) => Promise<SrefSizingResult>>();
const fetchSrefEnginesMock = vi.fn<() => Promise<SrefEngineSpec[]>>();

beforeEach(() => {
  fetchSrefSizingMock.mockResolvedValue(result);
  fetchSrefEnginesMock.mockResolvedValue(engines);
  setCalculationClient({
    ...localCalculationClient,
    srefSizing: fetchSrefSizingMock,
    srefEngines: fetchSrefEnginesMock,
  });
});

afterEach(() => {
  setCalculationClient(null);
  vi.clearAllMocks();
});

/**
 * A fresh jotai store per render, so no test inherits another's design
 * quantities. Anything that should survive a remount does so through
 * localStorage, which setupTests clears between tests.
 */
function renderPage(solve = true) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const store = createStore();
  if (solve) store.set(cruiseFractionAtom, 0.9247094817834837);
  const view = render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <SrefDesign />
      </QueryClientProvider>
    </Provider>
  );
  if (solve) {
    fireEvent.change(
      screen.getByLabelText("Prop efficiency · take-off estimate"),
      { target: { value: "0.45" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "SOLVE & CONFIRM" }));
  }
  return { ...view, store };
}

test("withholds results until the provisional inputs are confirmed", () => {
  renderPage(false);

  expect(screen.getByText("CALCULATION UNAVAILABLE")).toBeInTheDocument();
  expect(screen.getByText("WING AREA SREF").nextElementSibling).toHaveTextContent(
    "—"
  );
  expect(fetchSrefSizingMock).not.toHaveBeenCalled();
  expect(screen.queryByText("Constraint diagram — power loading vs wing loading")).toBeNull();
  expect(screen.getAllByText("PROVISIONAL").length).toBeGreaterThan(0);
  expect(screen.getAllByText("UNRESOLVED").length).toBeGreaterThan(0);
});

test("seeds the take-off efficiency rather than blocking on a zero", () => {
  renderPage(false);

  // A zero is not a missing number, it is a propeller that does no work, and
  // the only thing the sheet could say about it was "Must be greater than
  // zero." The tooltip already carried the band, so the sheet now starts in it.
  const field = screen.getByLabelText("Prop efficiency · take-off estimate");
  expect(field).toHaveValue(0.45);
  expect(field).toHaveAttribute("aria-invalid", "false");
});

test("names the band and the row a blocking entry sits in", () => {
  renderPage(false);

  fireEvent.change(screen.getByLabelText("Aspect ratio"), {
    target: { value: "0" },
  });

  expect(
    screen.getByText(
      "AERODYNAMICS → Aspect ratio — Must be greater than zero."
    )
  ).toBeInTheDocument();
});

test("says what a collapsed band is holding", () => {
  renderPage(false);

  // Every band starts closed, so the counts are the only way to tell a band
  // that wants attention from one that is settled.
  fireEvent.change(screen.getByLabelText("Aspect ratio"), {
    target: { value: "0" },
  });

  const band = screen.getByText("AERODYNAMICS").closest("summary");
  expect(band).toHaveTextContent("1 to fix");
  expect(band).toHaveTextContent("7 to confirm");
});

test("names the quantity that blocks the solve and the sheet that owns it", () => {
  renderPage(false);

  // MTOW derives the cruise fraction, so nothing typed on this sheet resolves
  // it. A disabled button and "complete the unresolved values" left the reader
  // hunting for an entry that does not exist here.
  expect(
    screen.getByText(/Cruise fraction is unresolved/)
  ).toBeInTheDocument();
  expect(screen.getByText(/Carry a method forward on 01 MTOW/)).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "SOLVE & CONFIRM" })
  ).toBeDisabled();
});

test("keeps every seeded value provisional until the reader changes it", () => {
  const { store } = renderPage(false);

  // Provisional is the default, not something an edit switches on.
  expect(store.get(quantityStatusesAtom).clMax).not.toBe("confirmed");
  expect(store.get(quantityStatusesAtom).stallSpeedKcas).not.toBe("confirmed");
  const before = screen.getAllByText("PROVISIONAL").length;
  expect(before).toBeGreaterThan(0);

  fireEvent.change(screen.getByLabelText("Max lift coefficient"), {
    target: { value: "1.6" },
  });

  // The one the reader replaced is theirs now. Writing the atom already
  // recorded that; changeField reset every Sref key on the same keystroke and
  // undid it, so no tag could ever be cleared by typing.
  expect(store.get(quantityStatusesAtom).clMax).toBe("confirmed");

  // Everything untouched is still a guess, and still says so.
  expect(store.get(quantityStatusesAtom).stallSpeedKcas).not.toBe("confirmed");
  expect(screen.getAllByText("PROVISIONAL").length).toBe(before - 1);
});

test("publishes the Sref-owned take-off efficiency on confirmation", () => {
  const { store } = renderPage();

  expect(store.get(propEfficiencyTakeoffAtom)).toBe(0.45);
});

test("renders workbook-parity summary and sized outputs", async () => {
  renderPage();

  // Sref and power are computed in the browser, so they render before the
  // constraint sweep comes back.
  expect(screen.getAllByText("23.95 m²").length).toBeGreaterThan(0);
  expect(screen.getAllByText("508.7 hp").length).toBeGreaterThan(0);

  expect(await screen.findByRole("table", { name: "Engine catalog" })).toHaveTextContent(
    "PT6A-67AG"
  );
});

test("recommends the closest engine that covers the power per engine", async () => {
  // Two engines, said out loud — the power per engine is what is under test.
  window.localStorage.setItem("design:engineCount", "2");
  renderPage();
  await screen.findByRole("table", { name: "Engine catalog" });

  // 508.7 hp over 2 engines is 254.3 hp each. The IO-540-D at 260 hp is the
  // closest fit; the turbofan is excluded because thrust is not horsepower.
  expect(screen.getByText(/RECOMMENDED FOR 254.3 HP/)).toBeInTheDocument();
  const shortlist = screen.getByText(/RECOMMENDED FOR/).parentElement!;
  expect(shortlist).toHaveTextContent("Lycoming IO-540-D");
  expect(shortlist).not.toHaveTextContent("FJ44-4A");

  // Selected by default, and carried into the summary aside.
  expect(screen.getAllByText("IO-540-D").length).toBeGreaterThan(0);
});

test("the engine catalog is fetched once, not per solve", async () => {
  renderPage();
  await screen.findByRole("table", { name: "Engine catalog" });

  fireEvent.change(screen.getByLabelText("Maximum speed"), {
    target: { value: "180" },
  });
  fireEvent.click(screen.getByRole("button", { name: "SOLVE & CONFIRM" }));

  await screen.findByRole("table", { name: "Engine catalog" });
  expect(fetchSrefEnginesMock).toHaveBeenCalledTimes(1);
  expect(fetchSrefSizingMock).toHaveBeenCalledTimes(2);
});

test("explanatory hints open instantly and cite the source", async () => {
  renderPage();

  await screen.findAllByText("23.95 m²");

  const cd0Help = screen.getByTestId("help-cd0");
  const cd0Tip = document.getElementById(cd0Help.getAttribute("aria-describedby")!);
  expect(cd0Tip).toHaveTextContent("0.020–0.035");
  expect(cd0Tip).toHaveTextContent("DRAG ANALYSIS");
  // No native title attribute: the tooltip is CSS-driven, so it has no delay.
  expect(cd0Help).not.toHaveAttribute("title");

  const muTip = document.getElementById(
    screen.getByTestId("help-rollingFriction").getAttribute("aria-describedby")!
  );
  expect(muTip).toHaveTextContent("Dry asphalt or concrete 0.03–0.05");
  expect(muTip).toHaveTextContent("Gudmundsson Table 17-3");
});

test("derived cells are read-only and recompute from their dependencies", async () => {
  renderPage();
  await screen.findAllByText("23.95 m²");

  // k = 1/(π·AR·e) and L/Dmax = 1/(2√(k·CD0)) are outputs, not inputs.
  expect(screen.getByLabelText("Induced drag factor").tagName).toBe("OUTPUT");
  expect(screen.getByLabelText("L/D maximum").tagName).toBe("OUTPUT");
  expect(screen.getByLabelText("Induced drag factor")).toHaveTextContent("0.054014");

  // Widening the wing drops k and lifts L/D max without a round trip.
  fireEvent.change(screen.getByLabelText("Aspect ratio"), {
    target: { value: "10" },
  });
  expect(screen.getByLabelText("Induced drag factor")).toHaveTextContent("0.0421309");
  expect(screen.getByLabelText("L/D maximum")).toHaveTextContent("15.339");
});

test("wing loading tracks the stall limit until it is overridden", async () => {
  renderPage();
  await screen.findAllByText("23.95 m²");

  const wingLoading = screen.getByLabelText("Wing loading");
  expect(wingLoading).toHaveTextContent("22.6913");

  // W/S = ½·ρ₀·CLmax·(Vs·1.688)², so a higher CLmax moves the design point.
  fireEvent.change(screen.getByLabelText("Max lift coefficient"), {
    target: { value: "2.0" },
  });
  expect(screen.getByLabelText("Wing loading")).toHaveTextContent("25.2125");

  fireEvent.click(screen.getByRole("button", { name: "Override Wing loading" }));
  expect(screen.getByLabelText("Wing loading").tagName).toBe("INPUT");
});

test("values another stage owns are read-only, not typeable", async () => {
  renderPage();
  await screen.findByRole("table", { name: "Engine catalog" });

  // CD0 comes from Drag analysis and e from Wing & Airfoil. Typing into them
  // would write a number those stages overwrite the moment they run.
  expect(screen.getByLabelText("Parasite drag coefficient").tagName).toBe(
    "OUTPUT"
  );
  expect(screen.getByLabelText("Oswald span efficiency").tagName).toBe("OUTPUT");

  // Aspect ratio is a genuine choice, so it stays editable.
  expect(screen.getByLabelText("Aspect ratio").tagName).toBe("INPUT");

  // The escape hatch is explicit.
  fireEvent.click(
    screen.getByRole("button", { name: "Override Parasite drag coefficient" })
  );
  expect(screen.getByLabelText("Parasite drag coefficient").tagName).toBe(
    "INPUT"
  );
});

test("quantities in a design loop carry a caution tag", async () => {
  renderPage();
  await screen.findByRole("table", { name: "Engine catalog" });

  const cd0Cell = screen
    .getByLabelText("Parasite drag coefficient")
    .closest("div")!;
  expect(cd0Cell).toHaveTextContent("CD0 ⇄ AREA");

  // A quantity outside every loop stays unmarked.
  const clMaxCell = screen.getByLabelText("Max lift coefficient").closest("div")!;
  expect(clMaxCell).not.toHaveTextContent("⇄");
});

test("shared quantities survive a remount, private ones too", async () => {
  const { unmount } = renderPage();
  await screen.findByRole("table", { name: "Engine catalog" });

  fireEvent.change(screen.getByLabelText("Aspect ratio"), {
    target: { value: "9.2" },
  });
  fireEvent.change(screen.getByLabelText("Take-off run"), {
    target: { value: "1800" },
  });
  unmount();

  renderPage();
  await screen.findByRole("table", { name: "Engine catalog" });
  expect(screen.getByLabelText("Aspect ratio")).toHaveValue(9.2);
  expect(screen.getByLabelText("Take-off run")).toHaveValue(1800);
});

test("says plainly when the design point is outside the allowed region", async () => {
  renderPage();
  await screen.findByRole("table", { name: "Engine catalog" });

  // W/S sits on the stall limit and W/P defaults to 11.5, but the take-off
  // run needs W/P at or below the take-off curve.
  // The verdict sits in the aside beside the figure, not below the engine
  // catalog where it used to land thirty rows away from the plot.
  const verdict = screen.getByRole("alert");
  expect(verdict).toHaveTextContent("POINT OUTSIDE THE REGION");
  expect(verdict.closest("aside")).not.toBeNull();
  expect(verdict).toHaveTextContent(/TAKE-OFF needs W\/P ≤/);
  expect(screen.getAllByText("OUTSIDE THE REGION").length).toBeGreaterThan(0);
});

test("flipping a requirement sense flips which side is allowed", async () => {
  renderPage();
  await screen.findByRole("table", { name: "Engine catalog" });

  // With take-off as a ceiling the point fails it. Read as a floor instead,
  // the same point satisfies it.
  expect(screen.getByRole("alert")).toHaveTextContent("TAKE-OFF");

  fireEvent.click(screen.getByRole("button", { name: "TAKE-OFF at least" }));
  expect(screen.queryByRole("alert")?.textContent ?? "").not.toContain(
    "TAKE-OFF needs"
  );
});

test("finds the allowed region and can place the point at its corner", async () => {
  renderPage();
  await screen.findByRole("table", { name: "Engine catalog" });

  expect(screen.getByText("ALLOWED REGION")).toBeInTheDocument();
  // Top-right corner of the region: the stall line meeting the take-off curve.
  expect(screen.getByText("22.691 lb/ft²")).toBeInTheDocument();
  expect(screen.getByText("9.658 lb/hp")).toBeInTheDocument();

  // The button names the point it will take, and what that point sizes to.
  fireEvent.click(screen.getByRole("button", { name: /USE THIS POINT/ }));

  // Placing the point at the corner has to actually land inside the region:
  // rounding the stored value used to nudge it over the stall line.
  expect(
    Number((screen.getByLabelText("Power loading") as HTMLInputElement).value)
  ).toBeCloseTo(9.658, 3);
  expect(screen.queryByRole("alert")).toBeNull();

  // And the figure has to follow, which means the point reaches the solver.
  await waitFor(() => {
    const last = fetchSrefSizingMock.mock.calls.at(-1)![0];
    expect(last.design_point.power_loading_lb_per_hp).toBeCloseTo(9.658, 3);
    expect(last.design_point.wing_loading_lb_per_ft2).toBeCloseTo(22.691, 3);
  });
});

test("says so when the requirements contradict each other", async () => {
  renderPage();
  await screen.findByRole("table", { name: "Engine catalog" });

  // Reading the ceiling as a cap puts its floor above the take-off ceiling.
  fireEvent.click(screen.getByRole("button", { name: "CEILING at most" }));

  expect(
    screen.getByText(/The requirements contradict each other/)
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /USE THIS POINT/ })).toBeNull();
});

test("the requirement senses default to the conventional Part 23 reading", async () => {
  renderPage();
  await screen.findByRole("table", { name: "Engine catalog" });

  // A stall speed and a take-off run are caps; climb, ceiling and speed are
  // floors. Getting these backwards inverts the whole diagram.
  expect(screen.getByRole("button", { name: "Stall speed at most" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "TAKE-OFF at most" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "CLIMB at least" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "CEILING at least" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "MAX SPEED at least" })).toHaveAttribute("aria-pressed", "true");
});

test("flags a requirement read the unusual way round and offers to restore it", async () => {
  renderPage();
  await screen.findByRole("table", { name: "Engine catalog" });

  // Nothing to say while every sense is the conventional one.
  expect(screen.queryByText(/READ THE UNUSUAL WAY ROUND/)).toBeNull();

  // Reading Vmax as a cap inverts half the diagram, so it is called out
  // rather than left to be discovered from a surprising allowed region.
  fireEvent.click(screen.getByRole("button", { name: "MAX SPEED at most" }));

  expect(screen.getByText(/1 READ THE UNUSUAL WAY ROUND/)).toBeInTheDocument();
  expect(screen.getByText(/must not exceed this/)).toBeInTheDocument();
  expect(screen.getAllByText("UNUSUAL").length).toBe(1);

  // Restoring puts back only the senses, not the whole sheet.
  fireEvent.click(screen.getByRole("button", { name: "READ THEM THE USUAL WAY" }));
  expect(screen.queryByText(/READ THE UNUSUAL WAY ROUND/)).toBeNull();
  expect(
    screen.getByRole("button", { name: "MAX SPEED at least" })
  ).toHaveAttribute("aria-pressed", "true");
});

test("blocks solve with an invalid input", async () => {
  renderPage();
  await screen.findAllByText("23.95 m²");

  fireEvent.change(screen.getByLabelText("Max lift coefficient"), {
    target: { value: "" },
  });
  fireEvent.click(screen.getByRole("button", { name: "SOLVE & CONFIRM" }));

  expect(screen.getAllByText("Enter a number.").length).toBeGreaterThan(0);
  expect(fetchSrefSizingMock).toHaveBeenCalledTimes(1);
});

/*
 * Two hand-written lists in one file: the quantities each field writes, and
 * the quantities confirming the sheet confirms. They drifted — the taxi and
 * climb fractions were in the first and not the second, so Sref was the only
 * writer of two quantities it never confirmed and Range blocked on them with
 * nowhere in the app to go. Adding a field to one list now fails here until it
 * is settled in the other.
 */
describe("the quantities Sref owns", () => {
  it("are exactly the ones confirming the sheet confirms", () => {
    const owned = Object.values(SREF_FIELD_QUANTITY_KEYS).filter(
      (key) => !SREF_UPSTREAM_QUANTITY_KEYS.includes(key)
    );

    expect([...SREF_QUANTITY_KEYS].sort()).toEqual(owned.sort());
  });

  it("leave the upstream ones to the stage that owns them", () => {
    for (const key of SREF_UPSTREAM_QUANTITY_KEYS) {
      expect(SREF_QUANTITY_KEYS).not.toContain(key);
    }
  });
});
