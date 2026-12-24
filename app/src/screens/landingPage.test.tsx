import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Provider, createStore } from "jotai";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter } from "react-router-dom";

import { setCalculationClient } from "../api/client";
import { localCalculationClient } from "../api/localCalculationClient";
import {
  aircraftTypeAtom,
  projectNameAtom,
  projectsAtom,
} from "../domain/atoms";
import { createStudy } from "../drones/model/study";
import { setStudyStore } from "../drones/storage/studyStore";
import { memoryStudyStore } from "../drones/tests/memoryStudyStore";
import LandingPage from "./landingPage";

afterEach(() => {
  setCalculationClient(null);
  setStudyStore(null);
});

test("a newly created project appears on the projects list", async () => {
  setCalculationClient({
    ...localCalculationClient,
    aircraftTypes: async () => [
      {
        value: "GA_Single",
        group: "General aviation",
        label: "Single engine",
      },
    ],
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const store = createStore();

  render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/projects/create"]}>
          <Link to="/">PROJECTS</Link>
          <LandingPage />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );

  const user = userEvent.setup();
  await user.type(screen.getByLabelText("PROJECT NAME"), "Kestrel Trainer");
  await user.click(screen.getByRole("button", { name: "CONTINUE →" }));
  await user.click(
    await screen.findByRole("radio", { name: /Single engine/i })
  );
  await user.click(screen.getByRole("button", { name: "CREATE SHEET SET →" }));
  await user.click(screen.getByRole("link", { name: "PROJECTS" }));

  expect(
    screen.getByRole("heading", { name: "Kestrel Trainer" })
  ).toBeVisible();
  expect(store.get(projectsAtom)).toMatchObject([
    { name: "Kestrel Trainer", aircraftType: "GA_Single" },
  ]);
});

test("recovers a project created before the list catalogue existed", async () => {
  setCalculationClient({
    ...localCalculationClient,
    aircraftTypes: async () => [],
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const store = createStore();
  store.set(projectNameAtom, "Legacy Glider");
  store.set(aircraftTypeAtom, "SailPlane_Unpowered");

  render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );

  expect(
    await screen.findByRole("heading", { name: "Legacy Glider" })
  ).toBeVisible();
  expect(store.get(projectsAtom)).toMatchObject([
    {
      id: "legacy-glider",
      name: "Legacy Glider",
      aircraftType: "SailPlane_Unpowered",
    },
  ]);
});

test("filters projects by name and aircraft class", async () => {
  setCalculationClient({
    ...localCalculationClient,
    aircraftTypes: async () => [
      {
        value: "GA_Single",
        group: "General aviation",
        label: "Single engine",
      },
      {
        value: "SailPlane_Unpowered",
        group: "Sailplane",
        label: "Unpowered",
      },
    ],
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const store = createStore();
  store.set(projectsAtom, [
    {
      id: "kestrel",
      name: "Kestrel",
      aircraftType: "GA_Single",
      createdAt: "2026-08-31T10:00:00.000Z",
    },
    {
      id: "rift-glider",
      name: "Rift Glider",
      aircraftType: "SailPlane_Unpowered",
      createdAt: "2026-08-30T10:00:00.000Z",
    },
  ]);

  render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );

  const user = userEvent.setup();
  await screen.findByText("General aviation · Single engine");
  await user.type(screen.getByLabelText("FILTER"), "sailplane");

  expect(screen.getByRole("heading", { name: "Rift Glider" })).toBeVisible();
  expect(
    screen.queryByRole("heading", { name: "Kestrel" })
  ).not.toBeInTheDocument();
  expect(screen.getByText("1 OF 2 SHOWN · STORED LOCALLY")).toBeVisible();
});

test("renders a not-found page with links back to workspaces on unknown routes", () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const store = createStore();

  render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/unknown/route"]}>
          <LandingPage />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );

  expect(screen.getByRole("heading", { name: "Page not found" })).toBeVisible();
  expect(screen.getByRole("link", { name: "PROJECTS" })).toHaveAttribute(
    "href",
    "/"
  );
  expect(screen.getByRole("link", { name: "DRONE STUDIES" })).toHaveAttribute(
    "href",
    "/drones"
  );
  expect(
    document.head
      .querySelector('meta[name="robots"]')
      ?.getAttribute("content")
  ).toBe("noindex, nofollow");
});

test("toggles between general aviation and drone workflows and identifies study limitations", async () => {
  const user = userEvent.setup();
  render(
    <Provider store={createStore()}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );

  expect(screen.getByRole("link", { name: "Create aircraft project" }))
    .toHaveAttribute("href", "/projects/create");
  expect(screen.getByRole("link", { name: "Open drone studies" }))
    .toHaveAttribute("href", "/drones");
  expect(
    screen.queryByRole("heading", {
      name: "CONCEPTUAL AIRCRAFT DESIGN WORKFLOW",
    })
  ).not.toBeInTheDocument();

  // Drones is selected by default with the 20 kg VTOL screenshots and checks.
  expect(screen.getByText("703 Wh")).toBeVisible();
  expect(screen.getByText("3,243 Wh")).toBeVisible();
  expect(screen.queryByText(/FULL WORKSPACE/i)).not.toBeInTheDocument();
  expect(
    screen.queryByText(/Development build · 20 kg VTOL/i)
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: /Open full-size Wing spar clearance/ })
  ).toHaveAttribute("href", "/studies/bay.webp");
  expect(
    screen.getByRole("link", { name: /Open full-size Exposed ribs and bay/ })
  ).toHaveAttribute("href", "/studies/bwb.webp");
  expect(
    screen.getByRole("link", {
      name: /Open full-size Lift distribution and airfoil section/,
    })
  ).toHaveAttribute("href", "/studies/lift.webp");
  expect(
    screen.queryByText("OPEN-SOURCE AIRCRAFT DESIGN")
  ).not.toBeInTheDocument();

  // Switch to General aviation and verify live MTOW sizing and workspace sheets.
  await user.click(screen.getByRole("button", { name: /GENERAL AVIATION/i }));
  expect(screen.getByText("2,854 lb")).toBeVisible();
  await user.selectOptions(screen.getByLabelText("Passengers"), "1");
  expect(screen.getByText("1,682 lb")).toBeVisible();
  expect(
    screen.getByRole("link", { name: /Open full-size Constraint diagram/ })
  ).toHaveAttribute("href", "/studies/area.webp");
  expect(
    screen.getByRole("link", { name: /Open full-size Aileron sizing/ })
  ).toHaveAttribute("href", "/studies/aileron.webp");
  expect(
    screen.getByRole("link", { name: /Open full-size Break-even economics/ })
  ).toHaveAttribute("href", "/studies/cost.webp");
  expect(
    screen.getByRole("link", { name: /Open full-size Manoeuvre envelope/ })
  ).toHaveAttribute("href", "/studies/envelope.webp");
});

test("lists aircraft projects and drone studies together with separate create buttons", async () => {
  setCalculationClient({
    ...localCalculationClient,
    aircraftTypes: async () => [
      {
        value: "GA_Single",
        group: "General aviation",
        label: "Single engine",
      },
    ],
  });
  const study = {
    ...createStudy("Survey VTOL", { launch: "vtol", layout: "conventional" }),
    updatedAt: "2026-09-02T10:00:00.000Z",
  };
  setStudyStore(memoryStudyStore([study]).store);

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const store = createStore();
  store.set(projectsAtom, [
    {
      id: "kestrel",
      name: "Kestrel",
      aircraftType: "GA_Single",
      createdAt: "2026-08-31T10:00:00.000Z",
    },
  ]);

  render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );

  const user = userEvent.setup();
  expect(
    await screen.findByRole("heading", { name: "Survey VTOL" })
  ).toBeVisible();
  expect(screen.getByRole("heading", { name: "Kestrel" })).toBeVisible();
  expect(screen.getByRole("link", { name: "CREATE AIRCRAFT +" })).toHaveAttribute(
    "href",
    "/projects/create"
  );
  expect(screen.getByRole("link", { name: "CREATE DRONE +" })).toHaveAttribute(
    "href",
    "/drones/create"
  );

  await user.click(screen.getByRole("button", { name: "DRONES" }));
  expect(screen.getByRole("heading", { name: "Survey VTOL" })).toBeVisible();
  expect(screen.queryByRole("heading", { name: "Kestrel" })).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "AIRCRAFT" }));
  expect(screen.getByRole("heading", { name: "Kestrel" })).toBeVisible();
  expect(screen.queryByRole("heading", { name: "Survey VTOL" })).not.toBeInTheDocument();
});
