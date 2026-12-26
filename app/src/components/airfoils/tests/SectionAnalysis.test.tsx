import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { setCalculationClient } from "../../../api/client";
import { localCalculationClient } from "../../../api/localCalculationClient";
import { SectionAnalysis } from "../SectionAnalysis";

afterEach(() => setCalculationClient(null));

function setup() {
  const client = new QueryClient();
  const calculate = vi.fn(localCalculationClient.sectionAnalysis);
  setCalculationClient({
    ...localCalculationClient,
    sectionAnalysis: calculate,
  });
  const view = (designation: string | null) => (
    <QueryClientProvider client={client}>
      <SectionAnalysis designation={designation} />
    </QueryClientProvider>
  );
  const { rerender } = render(view("2412"));
  return { calculate, change: (name: string | null) => rerender(view(name)) };
}
const enter = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
async function fill() {
  await userEvent.click(screen.getByText("NeuralFoil section analysis"));
  await screen.findByLabelText("Ncrit");
  enter("Reynolds number", "500000");
  enter("Mach number", "0.05");
  enter("Ncrit", "9");
  enter("Angle of attack [°]", "4");
}
it("loads on demand, updates with the chosen section and clears stale results", async () => {
  const { calculate, change } = setup();
  expect(calculate).not.toHaveBeenCalled();
  await fill();
  expect(await screen.findByText("0.7450")).toBeVisible();
  expect(screen.getByText("0.00861")).toBeVisible();
  expect(screen.getByText("0.9715")).toBeVisible();
  expect(calculate).toHaveBeenCalledTimes(1);
  change("0012");
  expect(screen.queryByText("0.7450")).toBeNull();
  expect(await screen.findByText("Model confidence")).toBeVisible();
  expect(calculate).toHaveBeenLastCalledWith(
    expect.objectContaining({ designation: "0012" })
  );
  enter("Mach number", " ");
  expect(screen.queryByText("Model confidence")).toBeNull();
  enter("Mach number", "0.8");
  expect(screen.getByText(/supports Mach up to/)).toBeVisible();
  expect(calculate).toHaveBeenCalledTimes(2);
  change(null);
  expect(screen.getByText(/Select or enter/)).toBeVisible();
});
it("lets a reviewer inspect a sampled angle and switch coefficients without solving again", async () => {
  const { calculate } = setup();
  await fill();
  await screen.findByText("0.7450");
  enter("End angle [°]", "8");
  const slider = await screen.findByRole("slider");
  const count = calculate.mock.calls.length;
  fireEvent.change(slider, { target: { value: "20" } });
  expect(slider).toHaveAttribute("aria-valuetext", "6°");
  await userEvent.click(screen.getByRole("button", { name: "Drag" }));
  expect(screen.getByRole("img", { name: /Drag ranges/ })).toBeVisible();
  expect(calculate).toHaveBeenCalledTimes(count);
  enter("End angle [°]", "3");
  expect(screen.queryByRole("slider")).toBeNull();
  expect(screen.queryByText("Drag coefficient")).toBeNull();
});
it("offers a retry when the model is unavailable", async () => {
  const { calculate } = setup();
  calculate.mockRejectedValueOnce(new Error("Missing chunk"));
  await fill();
  await userEvent.click(await screen.findByRole("button", { name: "Retry" }));
  expect(await screen.findByText("0.7450")).toBeVisible();
});
