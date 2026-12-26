import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AirfoilPicker from "../AirfoilPicker";

it("requires a deliberate choice and keeps predictions separate from applied data", async () => {
  const onApply = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AirfoilPicker applied={null} onApply={onApply} />
    </QueryClientProvider>
  );
  expect(screen.getByText("Pick an airfoil from the list.")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "NACA 0012" }));
  await userEvent.click(screen.getByText("NeuralFoil section analysis"));
  await screen.findByLabelText("Ncrit");
  for (const [label, value] of [
    ["Ncrit", "9"],
    ["Reynolds number", "500000"],
    ["Mach number", "0.05"],
    ["Angle of attack [°]", "4"],
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  expect(await screen.findByText("Model confidence")).toBeVisible();
  expect(onApply).not.toHaveBeenCalled();
  await userEvent.click(
    screen.getByRole("button", { name: "Use this airfoil" })
  );
  expect(onApply).toHaveBeenCalledWith(
    expect.objectContaining({ clmaxAtRe3M: undefined, clmaxAtRe6M: undefined }),
    "NACA 0012"
  );
});
