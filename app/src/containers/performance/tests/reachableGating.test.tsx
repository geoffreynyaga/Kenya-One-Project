/*
 * These sheets were unreachable in the running app while every unit test
 * passed, because the tests wrote the shared atoms directly and so skipped the
 * question the reader actually faces: is there anything on screen that can
 * resolve this? Everything here goes through the UI.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { ReactNode } from "react";

import {
  clMaxAtom,
  committedStagesAtom,
  cruiseAltitudeFtAtom,
  cruiseSpeedKnotsAtom,
  mtowLbAtom,
  propEfficiencyCruiseAtom,
  quantityStatusesAtom,
  selectedEngineAtom,
} from "../../../domain/atoms";
import DragAnalysis from "../../drag/DragAnalysis";
import WingAndAirfoil from "../../wingAndAirfoil/WingAndAirfoil";
import Cruise from "../cruise/Cruise";
import Landing from "../landing/Landing";

vi.mock("plotly.js-basic-dist", () => ({ default: {} }));
vi.mock("react-plotly.js/factory", () => ({
  __esModule: true,
  default: () => () => null,
}));

beforeEach(() => window.localStorage.clear());

/** Some sheets fetch through TanStack Query; give them a client. */
function withProviders(store: ReturnType<typeof createStore>, ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return (
    <QueryClientProvider client={client}>
      <Provider store={store}>{ui}</Provider>
    </QueryClientProvider>
  );
}

/** What the blocked result still asks for. */
const waiting = () =>
  screen
    .getByRole("heading", { name: "This result waits for:" })
    .closest("section")?.textContent;

const rowOf = (input: string) =>
  document.querySelector(input)!.closest("div")!.parentElement!;

/** Everything an upstream stage can actually confirm today, and nothing more. */
function upstreamDoneStore() {
  const store = createStore();
  store.set(mtowLbAtom, 3697);
  store.set(cruiseAltitudeFtAtom, 10000);
  store.set(cruiseSpeedKnotsAtom, 140);
  store.set(propEfficiencyCruiseAtom, 0.78);
  store.set(clMaxAtom, 1.6);
  store.set(selectedEngineAtom, {
    number: 4,
    name: "IO-540-D",
    ratedHp: 750,
    rpm: 2700,
  });
  store.set(quantityStatusesAtom, {
    mtowLb: "confirmed",
    cruiseAltitudeFt: "confirmed",
    cruiseSpeedKnots: "confirmed",
    propEfficiencyCruise: "confirmed",
    clMax: "confirmed",
    aspectRatio: "confirmed",
    oswaldEfficiency: "confirmed",
    cd0: "confirmed",
    taperRatio: "confirmed",
    sectionMomentCoefficient: "confirmed",
    fuelFraction: "confirmed",
    propellerDiameterFt: "confirmed",
    hubDiameterRatio: "confirmed",
  });
  store.set(committedStagesAtom, {
    mtow: true,
    sref: true,
    performance: false,
    wingAndAirfoil: true,
    drag: true,
    vn: false,
    detailedWeights: false,
    wingStructural: false,
    costs: false,
  });
  return store;
}

describe("a seeded quantity can be resolved from the sheet that needs it", () => {
  it("Cruise offers every ownerless quantity as an editable seed row", () => {
    render(
      <Provider store={upstreamDoneStore()}>
        <Cruise />
      </Provider>
    );

    // Each of these blocked Cruise with "Confirm ... in its owning stage"
    // while no stage owned them and no field existed anywhere.
    for (const key of [
      "clAtMinimumDrag",
      "stallAngleDeg",
      "tailArmFt",
      "thrustArmFt",
      "thrustLineOffsetFt",
      "aerodynamicCentreMac",
      "mainGearMac",
    ]) {
      const input = document.querySelector(`#cr-seed-${key}`);
      expect(input, `no seed input for ${key}`).not.toBeNull();
      expect((input as HTMLInputElement).value).not.toBe("");
    }
  });

  it("accepting a seed clears that quantity from the blocker list", () => {
    render(
      <Provider store={upstreamDoneStore()}>
        <Cruise />
      </Provider>
    );
    expect(waiting()).toMatch(/tail arm/i);

    const row = rowOf("#cr-seed-tailArmFt");
    fireEvent.click(
      within(row).getByRole("button", { name: /^Confirm/ })
    );

    expect(waiting()).not.toMatch(/tail arm/i);
  });

  it("typing over a seed resolves it too", () => {
    render(
      <Provider store={upstreamDoneStore()}>
        <Cruise />
      </Provider>
    );
    fireEvent.change(document.querySelector("#cr-seed-thrustArmFt")!, {
      target: { value: "2.4" },
    });

    expect(waiting()).not.toMatch(/thrust arm/i);
  });

  it("a seed row offers no accept button once it is resolved", () => {
    render(
      <Provider store={upstreamDoneStore()}>
        <Cruise />
      </Provider>
    );
    const row = rowOf("#cr-seed-mainGearMac");
    fireEvent.click(
      within(row).getByRole("button", { name: /^Confirm/ })
    );

    expect(
      within(row).queryByRole("button", { name: /^Confirm/ })
    ).toBeNull();
    expect(within(row).queryByText("Estimate.")).toBeNull();
  });

  it("resolving every seed leaves Cruise with no unresolved upstream", () => {
    render(
      <Provider store={upstreamDoneStore()}>
        <Cruise />
      </Provider>
    );
    document.querySelectorAll('input[id^="cr-seed-"]').forEach((input) => {
      const row = rowOf(`#${input.id}`);
      const button = within(row).queryByRole("button", {
        name: /^Confirm/,
      });
      if (button) fireEvent.click(button);
    });

    for (const sheet of ["Takeoff weight", "Wing area", "Drag"])
      expect(waiting()).not.toContain(sheet);
    expect(waiting()).not.toMatch(/tail arm|thrust|stall angle|main-gear/i);
  });

  it("Landing offers the approach speed ratio it used to demand from nowhere", () => {
    render(
      <Provider store={upstreamDoneStore()}>
        <Landing />
      </Provider>
    );
    expect(waiting()).toMatch(/approach speed ratio/i);

    const row = rowOf("#ld-seed-approachSpeedRatio");
    fireEvent.click(
      within(row).getByRole("button", { name: /^Confirm/ })
    );

    expect(waiting()).not.toMatch(/approach speed ratio/i);
  });
});

describe("a stage the reader can actually confirm", () => {
  it("Wing & Airfoil commits and withdraws on edit", () => {
    const store = createStore();
    render(withProviders(store, <WingAndAirfoil />));
    expect(store.get(committedStagesAtom).wingAndAirfoil).toBe(false);

    fireEvent.click(
      screen.getByRole("button", { name: "Confirm wing and airfoil" })
    );
    expect(store.get(committedStagesAtom).wingAndAirfoil).toBe(true);

    // A later edit means the confirmation no longer describes the sheet.
    fireEvent.change(document.querySelector("#aero-taperRatio")!, {
      target: { value: "0.5" },
    });
    expect(store.get(committedStagesAtom).wingAndAirfoil).toBe(false);
  });

  /*
   * Setting the stage flag alone was not enough: Cruise asks for the taper
   * ratio and the section moment slope by name, and went on demanding they be
   * confirmed "in their owning stage" after that stage had just been signed
   * off. Confirming the sheet has to confirm what the sheet owns.
   */
  it("confirming Wing & Airfoil confirms the quantities it owns", () => {
    const store = createStore();
    render(withProviders(store, <WingAndAirfoil />));

    fireEvent.click(
      screen.getByRole("button", { name: "Confirm wing and airfoil" })
    );

    const statuses = store.get(quantityStatusesAtom);
    expect(statuses.taperRatio).toBe("confirmed");
    expect(statuses.sectionMomentCoefficient).toBe("confirmed");
  });

  it("editing the taper ratio publishes it as a decided quantity", () => {
    const store = createStore();
    render(withProviders(store, <WingAndAirfoil />));
    expect(store.get(quantityStatusesAtom).taperRatio).toBeUndefined();

    fireEvent.change(document.querySelector("#aero-taperRatio")!, {
      target: { value: "0.5" },
    });

    expect(store.get(quantityStatusesAtom).taperRatio).toBe("confirmed");
  });

  /*
   * The path a reader actually walks: confirm the two sheets, then open
   * Cruise. Every other test here pre-sets the store, so none of them would
   * have caught Cruise still naming these four after both sheets were signed.
   */
  it("confirming both sheets clears the four blockers they own", () => {
    const store = upstreamDoneStore();
    store.set(committedStagesAtom, {
      ...store.get(committedStagesAtom),
      wingAndAirfoil: false,
      drag: false,
    });
    const { taperRatio, sectionMomentCoefficient, ...rest } =
      store.get(quantityStatusesAtom);
    expect(taperRatio).toBe("confirmed"); // the fixture sets both
    expect(sectionMomentCoefficient).toBe("confirmed");
    store.set(quantityStatusesAtom, rest);

    const wing = render(withProviders(store, <WingAndAirfoil />));
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm wing and airfoil" })
    );
    wing.unmount();

    const drag = render(withProviders(store, <DragAnalysis />));
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm drag" })
    );
    drag.unmount();

    render(withProviders(store, <Cruise />));
    for (const need of [
      "Wing and airfoil",
      "Drag",
      "taper ratio",
      "pitching-moment",
    ])
      expect(waiting(), `${need} still blocks`).not.toContain(need);
  });

  it("Drag analysis commits and withdraws on edit", () => {
    const store = createStore();
    const { container } = render(withProviders(store, <DragAnalysis />));
    expect(store.get(committedStagesAtom).drag).toBe(false);

    fireEvent.click(
      screen.getByRole("button", { name: "Confirm drag" })
    );
    expect(store.get(committedStagesAtom).drag).toBe(true);

    const field =
      container.querySelector<HTMLInputElement>('input[id^="drag-"]')!;
    fireEvent.change(field, { target: { value: "3" } });
    expect(store.get(committedStagesAtom).drag).toBe(false);
  });
});
