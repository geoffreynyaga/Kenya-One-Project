import { fireEvent, render, screen } from "@testing-library/react";
import { Provider, createStore } from "jotai";

import { tailArmFtAtom } from "../../../../domain/atoms";
import Rudder from "../Rudder";

vi.mock("plotly.js-basic-dist", () => ({ default: {} }));
vi.mock("react-plotly.js/factory", () => ({
  __esModule: true,
  default: () => () => null,
}));

beforeEach(() => window.localStorage.clear());

const resultFor = (label: string) =>
  screen.getByText(label).closest("div")!.querySelector("dd")!.textContent!;

describe("Rudder", () => {
  /*
   * The fin arm was typed in here as 4.299 m while the elevator sheet held
   * 5.100 m for the same aeroplane. It is now carried from Control 01, so
   * moving it there has to move this sheet.
   */
  it("carries the fin arm from the tail arm sheet", () => {
    const armShown = () =>
      screen.getByText("Fin arm").closest("div")!.lastElementChild!.textContent;

    const store = createStore();
    const { rerender } = render(
      <Provider store={store}>
        <Rudder />
      </Provider>
    );
    const before = armShown();

    store.set(tailArmFtAtom, store.get(tailArmFtAtom) + 4.5);
    rerender(
      <Provider store={store}>
        <Rudder />
      </Provider>
    );

    // The row prints three decimals, so compare at that resolution.
    expect(parseFloat(armShown()!)).toBeCloseTo(
      parseFloat(before!) + 4.5 * 0.3048,
      2
    );
  });

  it("shows the drawings and both curves without opening anything", () => {
    const { container } = render(<Rudder />);

    const figures = container.querySelectorAll("figure");
    expect(figures).toHaveLength(4);
    figures.forEach((figure) => expect(figure.closest("details")).toBeNull());
  });

  it("needs more rudder in a stronger crosswind", () => {
    const { container } = render(<Rudder />);

    const needed = () => parseFloat(resultFor("Rudder for the crosswind"));
    const before = needed();
    fireEvent.change(container.querySelector("#ru-crosswindKnots")!, {
      target: { value: "35" },
    });

    expect(needed()).toBeGreaterThan(before);
  });

  it("says so once an engine failure needs more rudder than there is", () => {
    const { container } = render(<Rudder />);
    expect(
      screen.getByRole("heading", { level: 1, name: /of the 30° of rudder/ })
    ).toBeInTheDocument();

    fireEvent.change(container.querySelector("#ru-maxDeflectionDeg")!, {
      target: { value: "20" },
    });
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /An engine failure needs .* only 20° is available/,
      })
    ).toBeInTheDocument();
  });

  it("resizes the fin when the fin area is edited", () => {
    const { container } = render(<Rudder />);

    const finSpan = () =>
      parseFloat(screen.getByText(/^Fin .* high/).textContent!.slice(4));
    const before = finSpan();

    fireEvent.click(screen.getByText("Fin"));
    fireEvent.change(container.querySelector("#ru-verticalTailAreaM2")!, {
      target: { value: "6" },
    });

    // Span goes as the root of the area, so a bigger fin is a taller one.
    expect(finSpan()).toBeGreaterThan(before);
  });

  it("keeps every cell reference inside a tooltip", () => {
    const { container } = render(<Rudder />);
    container.querySelectorAll('[role="tooltip"]').forEach((n) => n.remove());
    expect(container.textContent ?? "").not.toMatch(/WORKBOOK/);
  });
});
