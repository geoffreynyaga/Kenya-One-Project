import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Provider, createStore } from "jotai";
import { render, screen, within } from "@testing-library/react";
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
  await user.type(screen.getByLabelText("Name this aircraft"), "Kestrel Trainer");
  await user.click(screen.getByRole("button", { name: "Choose a category" }));
  await user.click(
    await screen.findByRole("radio", { name: /Single engine/i })
  );
  await user.click(screen.getByRole("button", { name: "Create aircraft" }));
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
  await screen.findByText("General aviation, single engine");
  await user.type(screen.getByLabelText("Find a project"), "sailplane");

  expect(screen.getByRole("heading", { name: "Rift Glider" })).toBeVisible();
  expect(
    screen.queryByRole("heading", { name: "Kestrel" })
  ).not.toBeInTheDocument();

  await user.type(screen.getByLabelText("Find a project"), "zzz");
  expect(screen.getByText(/No project matches/)).toBeVisible();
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
  expect(screen.getByRole("link", { name: "Projects" })).toHaveAttribute(
    "href",
    "/projects"
  );
  expect(screen.getByRole("link", { name: "Drone studies" })).toHaveAttribute(
    "href",
    "/drones"
  );
  expect(
    document.head
      .querySelector('meta[name="robots"]')
      ?.getAttribute("content")
  ).toBe("noindex, nofollow");
});

function renderAt(path: string) {
  render(
    <Provider store={createStore()}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[path]}>
          <LandingPage />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

test("the landing page starts either workflow and opens drone and aircraft examples", async () => {
  const user = userEvent.setup();
  renderAt("/");

  expect(
    screen.getByRole("link", { name: "Design an aircraft" })
  ).toHaveAttribute("href", "/projects/create");
  expect(screen.getByRole("link", { name: "Design a drone" })).toHaveAttribute(
    "href",
    "/drones/create"
  );
  expect(
    screen.getByRole("img", { name: /aircraft with an aluminium skin/ })
  ).toHaveAttribute("src", "/images/ga-aluminium.webp");
  expect(
    screen.getByRole("heading", { name: "Start from any of 13 crewed categories" })
  ).toBeVisible();

  const results = () =>
    within(
      screen.getByRole("complementary", { name: "Results for this example" })
    );
  expect(screen.getByRole("img", { name: /^Blended wing/ })).toBeVisible();
  expect(results().getByText("2.13 kg")).toBeVisible();

  await user.click(screen.getByRole("button", { name: /Cargo VTOL/ }));
  await user.click(results().getByRole("button", { name: "Hover" }));
  expect(results().getByText("210%")).toBeVisible();
});

test("the light twin examples show live results", async () => {
  const user = userEvent.setup();
  renderAt("/");

  await user.click(screen.getByRole("button", { name: /Weight/ }));
  expect(
    screen.getByRole("img", { name: /5,543 pounds for Raymer/ })
  ).toBeVisible();
  expect(screen.getByText("562 lb")).toBeVisible();

  await user.click(screen.getByRole("button", { name: /Power/ }));
  expect(screen.getByText("Your design, 473 hp")).toBeVisible();

  await user.click(screen.getByRole("button", { name: /Envelope/ }));
  expect(screen.getByText("Corner, 118.9 kt at 3.8 g")).toBeVisible();
});

test("the projects page opens without any projects", () => {
  renderAt("/projects");
  expect(screen.getByRole("heading", { name: "Projects" })).toBeVisible();
  expect(screen.getByText(/No projects yet/)).toBeVisible();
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
  expect(screen.getByRole("link", { name: "New aircraft" })).toHaveAttribute(
    "href",
    "/projects/create"
  );
  expect(screen.getByRole("link", { name: "New drone" })).toHaveAttribute(
    "href",
    "/drones/create"
  );

  await user.click(screen.getByRole("button", { name: "Drones" }));
  expect(screen.getByRole("heading", { name: "Survey VTOL" })).toBeVisible();
  expect(screen.queryByRole("heading", { name: "Kestrel" })).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Aircraft" }));
  expect(screen.getByRole("heading", { name: "Kestrel" })).toBeVisible();
  expect(screen.queryByRole("heading", { name: "Survey VTOL" })).not.toBeInTheDocument();
});

test("deletes aircraft projects and drone studies after confirmation", async () => {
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
  const memory = memoryStudyStore([study]);
  setStudyStore(memory.store);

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
  store.set(projectNameAtom, "Kestrel");
  store.set(aircraftTypeAtom, "GA_Single");

  render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/projects"]}>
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

  // Canceling keeps the project intact.
  await user.click(screen.getByRole("button", { name: "Delete Kestrel" }));
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByRole("heading", { name: "Kestrel" })).toBeVisible();

  // Confirming deletes the aircraft project and clears projectNameAtom so it is not recreated.
  await user.click(screen.getByRole("button", { name: "Delete Kestrel" }));
  await user.click(
    screen.getByRole("button", { name: "Confirm delete Kestrel" })
  );
  expect(
    screen.queryByRole("heading", { name: "Kestrel" })
  ).not.toBeInTheDocument();
  expect(store.get(projectsAtom)).toEqual([]);
  expect(store.get(projectNameAtom)).toBe("");

  // Pressing Escape cancels confirmation on a drone study.
  await user.click(screen.getByRole("button", { name: "Delete Survey VTOL" }));
  await user.keyboard("{Escape}");
  expect(
    screen.queryByRole("button", { name: "Confirm delete Survey VTOL" })
  ).not.toBeInTheDocument();

  // Confirming deletes the drone study from IndexedDB / store and leaves the list empty.
  await user.click(screen.getByRole("button", { name: "Delete Survey VTOL" }));
  await user.click(
    screen.getByRole("button", { name: "Confirm delete Survey VTOL" })
  );
  expect(
    screen.queryByRole("heading", { name: "Survey VTOL" })
  ).not.toBeInTheDocument();
  expect(memory.rows.size).toBe(0);
  expect(screen.getByText(/No projects yet/)).toBeVisible();
});

test("shows a notice when deleting a drone study fails", async () => {
  const study = {
    ...createStudy("Survey VTOL", { launch: "vtol", layout: "conventional" }),
    updatedAt: "2026-09-02T10:00:00.000Z",
  };
  const memory = memoryStudyStore([study]);
  setStudyStore({
    ...memory.store,
    remove: async () => {
      throw new Error("Storage blocked");
    },
  });

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const store = createStore();

  render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/projects"]}>
          <LandingPage />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );

  const user = userEvent.setup();
  expect(
    await screen.findByRole("heading", { name: "Survey VTOL" })
  ).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Delete Survey VTOL" }));
  await user.click(
    screen.getByRole("button", { name: "Confirm delete Survey VTOL" })
  );

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Could not delete that drone study from this browser."
  );
  expect(screen.getByRole("heading", { name: "Survey VTOL" })).toBeVisible();
});
