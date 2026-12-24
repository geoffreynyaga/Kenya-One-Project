import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
import { openHint } from "../../testing/openHint";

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

/** An entry's input, or null where the value is only shown. */
const field = (id: string) => document.getElementById(id) as HTMLInputElement;

/** One side of a requirement: the least or the most allowed. */
const sense = (requirement: string, side: "At most" | "At least") =>
  within(screen.getByRole("group", { name: requirement })).getByRole("button", {
    name: side,
  });

/** The row of a value that is worked out rather than typed. */
const shown = (label: string) =>
  screen.getByText(label, { selector: "form span" }).closest(".shadow-carried");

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
      field("propEfficiencyTakeoff"),
      { target: { value: "0.45" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "Confirm wing area" }));
  }
  return { ...view, store };
}

test("withholds results until the provisional inputs are confirmed", () => {
  renderPage(false);

  expect(
    screen.getByRole("heading", { name: "This result waits for:" })
  ).toBeInTheDocument();
  expect(fetchSrefSizingMock).not.toHaveBeenCalled();
  expect(screen.queryByText("Power loading each requirement allows")).toBeNull();
  expect(screen.getAllByText("Estimate.").length).toBeGreaterThan(0);
});

test("seeds the take-off efficiency rather than blocking on a zero", () => {
  renderPage(false);

  // A zero is not a missing number, it is a propeller that does no work, and
  // the only thing the sheet could say about it was "Must be greater than
  // zero." The tooltip already carried the band, so the sheet now starts in it.
  const input = field("propEfficiencyTakeoff");
  expect(input).toHaveValue("0.45");
  expect(input).toHaveAttribute("data-wrong", "false");
});

test("names a blocking entry under this sheet", () => {
  renderPage(false);

  fireEvent.change(field("aspectRatio"), {
    target: { value: "0" },
  });

  expect(
    screen.getByText("This sheet").nextElementSibling
  ).toHaveTextContent("Aspect ratio");
  expect(screen.getByText("Must be greater than zero.")).toBeInTheDocument();
});

test("says what a collapsed band is holding", () => {
  renderPage(false);

  // Every band starts closed, so the counts are the only way to tell a band
  // that wants attention from one that is settled.
  fireEvent.change(field("aspectRatio"), {
    target: { value: "0" },
  });

  const band = screen.getByText("Aerodynamics").closest("summary");
  expect(band).toHaveTextContent("1 to fix");
  expect(band).toHaveTextContent("7 to confirm");
});

test("names the quantity that blocks the solve and the sheet that owns it", () => {
  renderPage(false);

  // MTOW derives the cruise fraction, so nothing typed on this sheet resolves
  // it. A disabled button and "complete the unresolved values" left the reader
  // hunting for an entry that does not exist here.
  expect(
    screen.getByText("Takeoff weight", { selector: "dt" }).nextElementSibling
  ).toHaveTextContent("Cruise fraction");
  expect(
    screen.queryByRole("button", { name: "Confirm wing area" })
  ).toBeNull();
});

test("keeps every seeded value provisional until the reader changes it", () => {
  const { store } = renderPage(false);

  // Provisional is the default, not something an edit switches on.
  expect(store.get(quantityStatusesAtom).clMax).not.toBe("confirmed");
  expect(store.get(quantityStatusesAtom).stallSpeedKcas).not.toBe("confirmed");
  const before = screen.getAllByText("Estimate.").length;
  expect(before).toBeGreaterThan(0);

  fireEvent.change(field("clMax"), {
    target: { value: "1.6" },
  });

  // The one the reader replaced is theirs now. Writing the atom already
  // recorded that; changeField reset every Sref key on the same keystroke and
  // undid it, so no tag could ever be cleared by typing.
  expect(store.get(quantityStatusesAtom).clMax).toBe("confirmed");

  // Everything untouched is still a guess, and still says so.
  expect(store.get(quantityStatusesAtom).stallSpeedKcas).not.toBe("confirmed");
  expect(screen.getAllByText("Estimate.").length).toBe(before - 1);
});

test("publishes the Sref-owned take-off efficiency on confirmation", () => {
  const { store } = renderPage();

  expect(store.get(propEfficiencyTakeoffAtom)).toBe(0.45);
});

test("shows the wing area and power for the known design", async () => {
  renderPage();

  expect(await screen.findByText("23.95 m²")).toBeInTheDocument();
  expect(screen.getAllByText("508.7 hp").length).toBeGreaterThan(0);

  expect(await screen.findByText("All engines")).toBeInTheDocument();
  expect(screen.getAllByText(/PT6A-67AG/).length).toBeGreaterThan(0);
});

test("recommends the closest engine that covers the power per engine", async () => {
  // Two engines, said out loud — the power per engine is what is under test.
  window.localStorage.setItem("design:engineCount", "2");
  renderPage();
  await screen.findByText("All engines");

  // 508.7 hp over 2 engines is 254.3 hp each. The IO-540-D at 260 hp is the
  // closest fit; the turbofan is excluded because thrust is not horsepower.
  const shortlist = screen
    .getByRole("heading", { name: "Engines closest to 254.3 hp" })
    .closest("section")!;
  expect(shortlist).toHaveTextContent("Lycoming IO-540-D");
  expect(shortlist).not.toHaveTextContent("FJ44-4A");

  // Selected by default, and carried into the results.
  expect(
    screen.getByText("Engine", { selector: "dt" }).nextElementSibling
  ).toHaveTextContent("Lycoming IO-540-D");
});

test("the engine catalog is fetched once, not per solve", async () => {
  renderPage();
  await screen.findByText("All engines");

  fireEvent.change(field("vmax"), {
    target: { value: "180" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Confirm wing area" }));

  await screen.findByText("All engines");
  expect(fetchSrefEnginesMock).toHaveBeenCalledTimes(1);
  expect(fetchSrefSizingMock).toHaveBeenCalledTimes(2);
});

test("explanatory hints open instantly and cite the source", async () => {
  renderPage();

  await screen.findByText("23.95 m²");

  const cd0Tip = openHint(screen.getByTestId("help-cd0"));
  expect(cd0Tip).toHaveTextContent("0.020–0.035");
  expect(cd0Tip).toHaveTextContent("DRAG ANALYSIS");

  const muTip = openHint(screen.getByTestId("help-rollingFriction"));
  expect(muTip).toHaveTextContent("Dry asphalt or concrete 0.03–0.05");
  expect(muTip).toHaveTextContent("Gudmundsson Table 17-3");
});

test("derived cells are read-only and recompute from their dependencies", async () => {
  renderPage();
  await screen.findByText("23.95 m²");

  // k = 1/(π·AR·e) and L/Dmax = 1/(2√(k·CD0)) are outputs, not inputs.
  expect(field("inducedDragFactor")).toBeNull();
  expect(field("ldMax")).toBeNull();
  expect(shown("Induced drag factor")).toHaveTextContent("0.054014");

  // Widening the wing drops k and lifts L/D max without a round trip.
  fireEvent.change(field("aspectRatio"), {
    target: { value: "10" },
  });
  expect(shown("Induced drag factor")).toHaveTextContent("0.0421309");
  expect(shown("Best lift to drag")).toHaveTextContent("15.339");
});

test("wing loading tracks the stall limit until it is overridden", async () => {
  renderPage();
  await screen.findByText("23.95 m²");

  expect(shown("Wing loading")).toHaveTextContent("22.6913");

  // W/S = ½·ρ₀·CLmax·(Vs·1.688)², so a higher CLmax moves the design point.
  fireEvent.change(field("clMax"), {
    target: { value: "2.0" },
  });
  expect(shown("Wing loading")).toHaveTextContent("25.2125");

  fireEvent.click(screen.getByRole("button", { name: "Replace Wing loading" }));
  expect(field("wingLoading").tagName).toBe("INPUT");
});

test("values another stage owns are read-only, not typeable", async () => {
  renderPage();
  await screen.findByText("All engines");

  // CD0 comes from Drag analysis and e from Wing & Airfoil. Typing into them
  // would write a number those stages overwrite the moment they run.
  expect(field("cd0")).toBeNull();
  expect(field("oswaldEfficiency")).toBeNull();

  // Aspect ratio is a genuine choice, so it stays editable.
  expect(field("aspectRatio").tagName).toBe("INPUT");

  // The escape hatch is explicit.
  fireEvent.click(
    screen.getByRole("button", { name: "Replace Parasite drag coefficient" })
  );
  expect(field("cd0").tagName).toBe(
    "INPUT"
  );
});

test("quantities in a design loop carry a caution tag", async () => {
  renderPage();
  await screen.findByText("All engines");

  expect(shown("Parasite drag coefficient")).toHaveTextContent(
    "Changes with the wing area"
  );
  expect(shown("Cruise speed")).not.toHaveTextContent("Changes with");
});

test("shared quantities survive a remount, private ones too", async () => {
  const { unmount } = renderPage();
  await screen.findByText("All engines");

  fireEvent.change(field("aspectRatio"), {
    target: { value: "9.2" },
  });
  fireEvent.change(field("takeoffRun"), {
    target: { value: "1800" },
  });
  unmount();

  renderPage();
  await screen.findByText("All engines");
  expect(field("aspectRatio")).toHaveValue("9.2");
  expect(field("takeoffRun")).toHaveValue("1800");
});

test("says plainly when the design point is outside the allowed region", async () => {
  renderPage();
  await screen.findByText("All engines");

  // W/S sits on the stall limit and W/P defaults to 11.5, but the take-off
  // run needs W/P at or below the take-off curve.
  const verdict = screen
    .getByRole("heading", { name: "The design point is not allowed" })
    .closest("section");
  expect(verdict).toHaveTextContent(/Takeoff needs [\d.]+ lb\/hp or less/);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
    /misses the takeoff/
  );
});

test("flipping a requirement sense flips which side is allowed", async () => {
  renderPage();
  await screen.findByText("All engines");

  // With take-off as a ceiling the point fails it. Read as a floor instead,
  // the same point satisfies it.
  expect(screen.getByText(/Takeoff needs/)).toBeInTheDocument();

  fireEvent.click(sense("Takeoff", "At least"));
  expect(screen.queryByText(/Takeoff needs/)).toBeNull();
});

test("finds the allowed region and can place the point at its corner", async () => {
  renderPage();
  await screen.findByText("All engines");

  // The corner of the region: the stall line meeting the takeoff curve.
  expect(
    screen.getByText(/^22.69 lb\/ft² and 9.66 lb\/hp still meet every/)
  ).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Use this point" }));

  // Placing the point at the corner has to actually land inside the region:
  // rounding the stored value used to nudge it over the stall line.
  expect(
    Number(field("powerLoading").value)
  ).toBeCloseTo(9.658, 3);
  expect(screen.queryByText("The design point is not allowed")).toBeNull();

  // And the figure has to follow, which means the point reaches the solver.
  await waitFor(() => {
    const last = fetchSrefSizingMock.mock.calls.at(-1)![0];
    expect(last.design_point.power_loading_lb_per_hp).toBeCloseTo(9.658, 3);
    expect(last.design_point.wing_loading_lb_per_ft2).toBeCloseTo(22.691, 3);
  });
});

test("says so when the requirements contradict each other", async () => {
  renderPage();
  await screen.findByText("All engines");

  // Reading the ceiling as a cap puts its floor above the take-off ceiling.
  fireEvent.click(sense("Ceiling", "At most"));

  expect(
    screen.getByText(/No wing loading meets every requirement at once/)
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Use this point" })).toBeNull();
});

test("the requirement senses default to the conventional Part 23 reading", async () => {
  renderPage();
  await screen.findByText("All engines");

  // A stall speed and a take-off run are caps; climb, ceiling and speed are
  // floors. Getting these backwards inverts the whole diagram.
  expect(sense("Stall speed", "At most")).toHaveAttribute("aria-pressed", "true");
  expect(sense("Takeoff", "At most")).toHaveAttribute("aria-pressed", "true");
  expect(sense("Climb", "At least")).toHaveAttribute("aria-pressed", "true");
  expect(sense("Ceiling", "At least")).toHaveAttribute("aria-pressed", "true");
  expect(sense("Top speed", "At least")).toHaveAttribute("aria-pressed", "true");
});

test("flags a requirement read the unusual way round and offers to restore it", async () => {
  renderPage();
  await screen.findByText("All engines");

  // Nothing to say while every sense is the conventional one.
  expect(screen.queryByText(/must not exceed this/)).toBeNull();

  // Reading Vmax as a cap inverts half the diagram, so it is called out
  // rather than left to be discovered from a surprising allowed region.
  fireEvent.click(sense("Top speed", "At most"));

  expect(screen.getByText(/must not exceed this/)).toBeInTheDocument();

  // Restoring puts back only the senses, not the whole sheet.
  fireEvent.click(screen.getByRole("button", { name: "Go back to the usual reading" }));
  expect(screen.queryByText(/must not exceed this/)).toBeNull();
  expect(
    sense("Top speed", "At least")
  ).toHaveAttribute("aria-pressed", "true");
});

test("blocks solve with an invalid input", async () => {
  renderPage();
  await screen.findByText("23.95 m²");

  fireEvent.change(field("clMax"), {
    target: { value: "" },
  });

  expect(screen.getByText("Enter a number.")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Confirm wing area" })
  ).toBeNull();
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
