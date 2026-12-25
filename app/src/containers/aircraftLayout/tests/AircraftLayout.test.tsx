import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, expect, test, vi } from "vitest";

import { SheetShell } from "../../../components/sheet/SheetFrame";
import AircraftLayout from "../AircraftLayout";
import type { Layout, Section, ViewportProps } from "../types";

const state = vi.hoisted(() => ({ layout: null as unknown, asked: "" }));

vi.mock("../useLayout", () => ({
  useLayout: (projectId: string) => {
    state.asked = projectId;
    return state.layout;
  },
}));
vi.mock("../Viewport", () => ({
  Viewport: ({ view, selected, onSelect }: ViewportProps) => (
    <button type="button" onClick={() => onSelect("wing")}>
      {JSON.stringify({ ...view, selected })}
    </button>
  ),
}));

const section = (over: Partial<Section>): Section => ({
  id: "wing",
  label: "Wing",
  ready: true,
  missing: [],
  facts: [],
  notes: [],
  fields: [],
  ...over,
});

const open = (over: Partial<Layout>) => {
  const setFinish = vi.fn();
  state.layout = {
    sections: [],
    finish: null,
    setFinish,
    warnings: [],
    scene: {},
    ...over,
  };
  render(
    <SheetShell.Provider value={{ href: (path) => `/projects/kestrel/${path}` }}>
      <MemoryRouter initialEntries={["/projects/kestrel/aircraft-layout"]}>
        <Routes>
          <Route
            path="/projects/:id/aircraft-layout"
            element={<AircraftLayout />}
          />
        </Routes>
      </MemoryRouter>
    </SheetShell.Provider>
  );
  return setFinish;
};

const drawing = () => screen.findByRole("button", { name: /"camera"/ });

beforeEach(() => {
  state.asked = "";
});

test("an empty layout says where each missing size is settled", async () => {
  const set = vi.fn();
  open({
    sections: [
      section({
        ready: false,
        missing: [{ path: "sref", label: "Aspect ratio" }],
      }),
      section({
        id: "body",
        label: "Fuselage",
        ready: false,
        fields: [
          { id: "length", label: "Length", unit: "m", value: "", hint: "Nose to tail.", set },
          { id: "offset", label: "Offset", unit: "m", value: "", hint: "Optional shift.", set },
        ],
      }),
    ],
  });
  expect(state.asked).toBe("kestrel");
  expect(
    screen.getByRole("heading", { name: "No parts can be drawn yet" })
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Wing area" })).toHaveAttribute(
    "href",
    "/projects/kestrel/sref"
  );

  const start = screen.getByRole("region", { name: "Where to begin" });
  await userEvent.click(within(start).getByRole("button", { name: "Fuselage" }));
  expect(screen.getAllByText("Enter a value.")).toHaveLength(1);
  await userEvent.type(screen.getByLabelText(/Length/, { selector: "input" }), "7");
  expect(set).toHaveBeenCalledWith("7");
});

test("a part picked in the drawing opens in the list and can be cleared", async () => {
  open({
    sections: [section({ facts: [{ label: "Span", value: "10 m" }] })],
  });
  const row = screen.getByRole("button", { name: "Wing Shown" });
  expect(row).toHaveAttribute("aria-expanded", "false");

  await userEvent.click(await drawing());
  expect(row).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByText("10 m")).toBeInTheDocument();

  await userEvent.click(row);
  expect(await drawing()).toHaveTextContent('"selected":null');

  await userEvent.click(row);
  await userEvent.click(
    screen.getByRole("button", { name: "Clear selection of Wing" })
  );
  expect(row).toHaveAttribute("aria-expanded", "false");
});

test("view controls reach the drawing and choosing a camera reframes it", async () => {
  open({ sections: [section({})] });
  await userEvent.click(screen.getByRole("button", { name: "Top" }));
  await userEvent.click(screen.getByRole("button", { name: "Cutaway" }));
  await userEvent.click(screen.getByRole("button", { name: "Propeller discs" }));
  await userEvent.click(screen.getByRole("button", { name: "Fit to view" }));
  expect(JSON.parse((await drawing()).textContent ?? "")).toEqual({
    camera: "top",
    skin: "open",
    dimensions: true,
    discs: false,
    fit: 2,
    selected: null,
  });
});

test("no finish is chosen until the person picks one", async () => {
  const setFinish = open({ warnings: ["The propeller meets the ground."] });
  expect(screen.getByText("Not chosen")).toBeInTheDocument();
  expect(screen.getByText("1 problem in the layout")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Carbon fibre" }));
  expect(setFinish).toHaveBeenCalledWith("carbon");
});

test("an estimate is confirmed as it stands and comes back when a field is left blank", async () => {
  const set = vi.fn(),
    restore = vi.fn();
  const field = {
    id: "y",
    label: "Root height",
    unit: "m",
    hint: "",
    set,
    restore,
  };
  open({
    sections: [
      section({ fields: [{ ...field, value: "0", estimate: true }] }),
      section({ id: "fin", label: "Fin", fields: [{ ...field, value: "" }] }),
    ],
  });
  const wing = screen.getByRole("button", { name: /^Wing/ });
  expect(wing).toHaveTextContent("1 to settle");
  await userEvent.click(wing);
  await userEvent.click(
    screen.getByRole("button", { name: "Confirm Root height" })
  );
  expect(set).toHaveBeenCalledWith("0");

  await userEvent.click(screen.getByRole("button", { name: /^Fin/ }));
  await userEvent.click(screen.getByPlaceholderText("Not set"));
  expect(restore).not.toHaveBeenCalled();
  await userEvent.tab();
  expect(restore).toHaveBeenCalledOnce();
});
