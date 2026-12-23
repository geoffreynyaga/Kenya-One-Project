import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { geometryOf } from "../model/designFields";
import {
  bodyWidthAt,
  meanChord,
  sideArea,
  stationsOf,
  wettedFactor,
} from "../model/geometry";
import { meshOf, normalOf } from "../model/mesh";
import { setStudyStore } from "../storage/studyStore";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

const RECTANGLE = {
  layout: "flying-wing",
  outline: "straight",
  span: "2",
  rootChord: "0.25",
  tipChord: "0.25",
  sweep: "0",
  dihedral: "0",
  thickness: "12",
};
const geometry = (choices: Record<string, string>) =>
  geometryOf(testStudy(choices).draft);

test("a full 2 m by 0.25 m rectangle has half a square metre", () => {
  const { areaM2, aspectRatio, mac, wettedM2 } = geometry(RECTANGLE);
  expect(areaM2).toBeCloseTo(0.5, 12);
  expect(aspectRatio).toBeCloseTo(8, 12);
  expect(mac?.chord).toBeCloseTo(0.25, 12);
  expect(wettedM2).toBeCloseTo(0.5 * (1.977 + 0.52 * 0.12), 12);
});

test("the mean chord matches the closed form for one tapered panel", () => {
  const taper = 0.4;
  const stations = stationsOf({ x: 0, chord: 0.5 }, [
    { y: 1.5, chord: 0.5 * taper, sweepDeg: 25 },
  ]);
  const mean = meanChord(stations);
  expect(mean.chord).toBeCloseTo(
    ((2 / 3) * 0.5 * (1 + taper + taper ** 2)) / (1 + taper),
    12
  );
  const meanY = ((1.5 / 3) * (1 + 2 * taper)) / (1 + taper);
  expect(mean.x).toBeCloseTo(meanY * Math.tan((25 * Math.PI) / 180), 12);
});

test("a break on a straight taper changes nothing", () => {
  const whole = stationsOf({ x: 0, chord: 1 }, [
    { y: 2, chord: 0.5, sweepDeg: 20 },
  ]);
  const split = stationsOf({ x: 0, chord: 1 }, [
    { y: 1, chord: 0.75, sweepDeg: 20 },
    { y: 2, chord: 0.5, sweepDeg: 20 },
  ]);
  expect(sideArea(split)).toBeCloseTo(sideArea(whole), 12);
  expect(meanChord(split).chord).toBeCloseTo(meanChord(whole).chord, 12);
  expect(sideArea(split, 0.5)).toBeCloseTo(sideArea(whole, 0.5), 12);
});

test("dihedral adds wetted area and leaves the plan area alone", () => {
  const flat = geometry(RECTANGLE);
  const tilted = geometry({ ...RECTANGLE, dihedral: "60" });
  expect(tilted.areaM2).toBe(flat.areaM2);
  expect(tilted.wettedM2).toBeCloseTo(2 * (flat.wettedM2 ?? 0), 10);
});

test("the wing hidden by a body is not wetted", () => {
  const plane = {
    ...RECTANGLE,
    layout: "conventional",
    bodyLength: "1.25",
    bodyWidth: "0.2",
    bodyHeight: "0.2",
    bodyNose: "0.5",
    tailplaneSpan: "0.6",
    tailplaneRoot: "0.1",
    tailplaneTip: "0.1",
    tailplaneSweep: "0",
    tailplanePosition: "2",
    finSpan: "0.2",
    finRoot: "0.1",
    finTip: "0.1",
    finSweep: "0",
    finPosition: "2",
  };
  // The body is centred on the wing root, so it covers its full width there.
  const surfaces = 0.25 * (2 - 0.2) + 0.6 * 0.1 + 0.2 * 0.1;
  const body = (3.4 * (Math.PI / 4) * 1.25 * 0.4) / 2;
  expect(geometry(plane).wettedM2).toBeCloseTo(
    surfaces * wettedFactor(0.12) + body,
    10
  );
  expect(geometry({ ...plane, finTip: "" }).wettedM2).toBeNull();
  expect(bodyWidthAt({ noseX: 0, length: 1, width: 0.2, height: 0.2 }, 1.2)).toBe(0);
});

test("a blended wing body always asks for its centre body edge", () => {
  expect(geometry({ ...RECTANGLE, layout: "bwb" }).wing).toBeNull();
  expect(
    geometry({
      ...RECTANGLE,
      layout: "bwb",
      breakShare: "30",
      breakChord: "0.25",
      outerSweep: "0",
    }).areaM2
  ).toBeCloseTo(0.5, 12);
});

test("a span change can be undone, and a lock stops it", async () => {
  const user = userEvent.setup();
  renderDrones("/design", testStudy(RECTANGLE));
  const span = await screen.findByLabelText("Span [m]");
  await user.clear(span);
  await user.type(span, "3");
  expect(screen.getByText("0.75 m²")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getByText("0.5 m²")).toBeVisible();
  expect(span).toHaveValue("2");

  await user.click(screen.getByRole("button", { name: "Lock span" }));
  await user.type(span, "5");
  expect(span).toHaveValue("2");
  expect(screen.queryByLabelText("Span slider")).toBeNull();
});

/** Volume enclosed by outward faces, by the divergence theorem. */
const volume = (faces: ReturnType<typeof meshOf>) =>
  faces.reduce((sum, face) => {
    const [x, y, z] = normalOf(face);
    const [[a, b, c]] = face;
    return sum + (a * x + b * y + c * z) / 6;
  }, 0);

test("the 3D shape closes around the volume its dimensions enclose", () => {
  const { wing, ...rest } = geometry(RECTANGLE);
  // The area under this thickness shape is 0.685 of thickness times chord.
  const section = 0.685 * 0.12 * 0.25 ** 2;
  expect(volume(meshOf({ wing, ...rest }, 0.12)) / (section * 2)).toBeCloseTo(
    1,
    1
  );
  const body = { noseX: 3, length: 1, width: 0.2, height: 0.3 };
  expect(
    volume(meshOf({ ...rest, wing: null, body }, 0.12)) /
      ((Math.PI / 6) * 1 * 0.2 * 0.3)
  ).toBeCloseTo(1, 1);
});

test("a change the current view cannot show switches to 3D", async () => {
  const user = userEvent.setup();
  renderDrones("/design", testStudy(RECTANGLE));
  await user.click(await screen.findByRole("button", { name: "Top" }));
  await user.type(screen.getByLabelText("Span [m]"), "5");
  expect(screen.getByRole("button", { name: "Top" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await user.type(screen.getByLabelText("Dihedral [°]"), "5");
  expect(screen.getByRole("button", { name: "3D" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
});

test("editing wing to tail moves the fin by the same distance in one undo", async () => {
  const user = userEvent.setup();
  renderDrones(
    "/design",
    testStudy({
      ...RECTANGLE,
      layout: "conventional",
      tailplanePosition: "1",
      finPosition: "1.1",
    })
  );
  await user.click(await screen.findByRole("button", { name: "Top" }));
  await user.click(
    screen.getByRole("button", { name: "Tailplane position dimension" })
  );
  const input = screen.getByLabelText("Edit Tailplane position");
  await user.clear(input);
  await user.type(input, "1.4{Enter}");
  expect(screen.getByLabelText("Fin position [m]")).toHaveValue("1.5");
  expect(screen.getByLabelText("Tailplane position [m]")).toHaveValue("1.4");
  await user.click(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getByLabelText("Fin position [m]")).toHaveValue("1.1");
  await user.click(screen.getByRole("button", { name: "Lock fin position" }));
  expect(
    screen.getByRole("button", { name: "Tailplane position dimension" })
  ).toHaveAttribute("aria-disabled", "true");
});

test("invalid plan dimensions cannot be applied", async () => {
  const user = userEvent.setup();
  renderDrones("/design", testStudy(RECTANGLE));
  await user.click(await screen.findByRole("button", { name: "Top" }));
  await user.click(screen.getByRole("button", { name: "Span dimension" }));
  const input = screen.getByLabelText("Edit Span");
  await user.clear(input);
  await user.type(input, "-1");
  expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled();
  await user.keyboard("{Escape}");
  expect(screen.getByLabelText("Span [m]")).toHaveValue("2");
});

test("a clear gap starts at the wing root trailing edge", async () => {
  const user = userEvent.setup();
  renderDrones(
    "/design",
    testStudy({
      ...RECTANGLE,
      layout: "conventional",
      tailplanePosition: "1",
      finPosition: "1.1",
    })
  );
  await user.click(await screen.findByRole("button", { name: "Top" }));
  await user.click(
    screen.getByRole("button", { name: "Tailplane position dimension" })
  );
  await user.selectOptions(screen.getByLabelText("Measure from"), "gap");
  const gap = screen.getByLabelText("Clear gap");
  expect(gap).toHaveValue("0.75");
  await user.clear(gap);
  await user.type(gap, "0.5{Enter}");
  expect(screen.getByLabelText("Tailplane position [m]")).toHaveValue("0.75");
  expect(screen.getByLabelText("Fin position [m]")).toHaveValue("0.85");
});

test("plan guides distinguish the gap from the root position and show hidden overlap", async () => {
  const user = userEvent.setup();
  renderDrones(
    "/design",
    testStudy({
      ...RECTANGLE,
      layout: "conventional",
      tailplanePosition: "0.15",
      finPosition: "0.2",
    })
  );
  await user.click(await screen.findByRole("button", { name: "Top" }));
  expect(screen.getByText(/tailplane overlaps the wing/)).toBeVisible();
  const dimension = screen.getByRole("button", {
    name: "Tailplane position dimension",
  });
  const endpoints = () =>
    Array.from(dimension.querySelectorAll("circle"), (node) =>
      Number(node.getAttribute("cx"))
    );
  const [leading, tail] = endpoints();
  expect(leading).toBeLessThan(tail);
  await user.click(dimension);
  await user.selectOptions(screen.getByLabelText("Measure from"), "gap");
  const [trailing, sameTail] = endpoints();
  expect(trailing).toBeGreaterThan(tail);
  expect(sameTail).toBe(tail);
  expect(dimension).toHaveTextContent("Clear gap -0.1 m");
  const input = screen.getByLabelText("Clear gap");
  await user.clear(input);
  await user.type(input, "0.3{Enter}");
  expect(screen.queryByText(/tailplane overlaps the wing/)).toBeNull();
});
