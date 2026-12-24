import { fireEvent, render, screen } from "@testing-library/react";

import Aileron from "../Aileron";

interface Trace {
  name: string;
  x: number[];
  line?: { width: number };
}

const plot = vi.hoisted(() => vi.fn((_props: { data: Trace[] }) => null));

vi.mock("plotly.js-basic-dist", () => ({ default: {} }));
vi.mock("react-plotly.js/factory", () => ({
  __esModule: true,
  default: () => plot,
}));

beforeEach(() => window.localStorage.clear());

describe("Aileron", () => {
  it("shows the to-scale planform and the bank curve without opening anything", () => {
    const { container } = render(<Aileron />);

    const figures = container.querySelectorAll("figure");
    expect(figures).toHaveLength(2);
    figures.forEach((figure) => expect(figure.closest("details")).toBeNull());
  });

  it("banks faster when the surface moves outboard", () => {
    const { container } = render(<Aileron />);

    const before = screen.getByText(/^Time to \d/).closest("div")!.querySelector("dd")?.textContent;
    fireEvent.change(container.querySelector("#al-outerSpanFraction")!, {
      target: { value: "0.98" },
    });
    const after = screen.getByText(/^Time to \d/).closest("div")!.querySelector("dd")?.textContent;

    expect(after).not.toBe(before);
    expect(parseFloat(after!)).toBeLessThan(parseFloat(before!));
  });

  it("relabels the requirement when the bank angle changes", () => {
    const { container } = render(<Aileron />);

    fireEvent.click(screen.getByText("Roll requirement"));
    fireEvent.change(container.querySelector("#al-requiredBankDeg")!, {
      target: { value: "45" },
    });

    expect(screen.getByText("Time to 45°")).toBeInTheDocument();
  });

  it("draws the corrected roll as the main line, past the time allowed", () => {
    render(<Aileron />);

    expect(screen.getByText("Time to bank 30°")).toBeInTheDocument();
    expect(
      screen.getByRole("img", {
        name: "The aircraft banks 30° in 1.91 s, against 1.8 s allowed",
      })
    ).toBeInTheDocument();

    const traces = plot.mock.lastCall![0].data;
    const named = (name: string) => traces.find((trace) => trace.name === name);
    expect(named("Corrected")!.line!.width).toBeGreaterThan(
      named("Units error, 0.61 s")!.line!.width
    );
    expect(named("1.91 s")!.x[0]).toBeGreaterThan(1.8);
  });

  it("keeps every cell reference inside a tooltip", () => {
    const { container } = render(<Aileron />);
    container.querySelectorAll('[role="tooltip"]').forEach((n) => n.remove());
    expect(container.textContent ?? "").not.toMatch(/WORKBOOK/);
  });
});
