import { render, screen, fireEvent } from "@testing-library/react";
import { Cabin } from "../Cabin";
import { frame, loftPoint, type CabinGeometry } from "../fuselage";

const body = { length: 8, width: 1.5, depth: 1.6 };
test("the loft honours both endpoints and the maximum cabin dimensions", () => {
  expect(frame(body, 0).x).toBe(0);
  expect(frame(body, 1).x).toBe(body.length);
  expect(loftPoint(body, 0.35, 0)[2]).toBeCloseTo(0.75);
  expect(loftPoint(body, 0.35, Math.PI / 2)[1]).toBeCloseTo(0.8);
  for (let i = 0; i <= 1000; i++) {
    const f = frame(body, i / 1000);
    expect(f.rz).toBeLessThanOrEqual(body.width / 2);
    expect(f.ry).toBeLessThanOrEqual(body.depth / 2);
  }
});

test("internal measurements and seated people follow the chosen row", () => {
  const scene: CabinGeometry = {
    body,
    cabin: { floor: -0.6, width: 1.1, height: 1.3 },
    people: [
      { at: [2, 0, 0], height: 0.9, pilot: true, name: "Pilot", row: 0 },
      { at: [3, 0, 0], height: 0.94, pilot: false, name: "Passenger", row: 1 },
    ],
  };
  render(
    <Cabin scene={scene} view={{ dimensions: true }} onSelect={() => {}} />
  );
  expect(screen.getByText("110.0 cm inside")).toBeVisible();
  expect(screen.getByText("130.0 cm clear")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Row 2" }));
  expect(screen.getByText(/at 3.00 m/)).toBeVisible();
  expect(screen.getByText("Passenger")).toBeInTheDocument();
});
test("an exterior alone does not establish usable space", () => {
  render(
    <Cabin scene={{ body }} view={{ dimensions: true }} onSelect={() => {}} />
  );
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getByText("Enter the clear cabin dimensions")).toBeVisible();
});
