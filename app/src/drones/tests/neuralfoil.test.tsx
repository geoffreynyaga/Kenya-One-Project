import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { wingReynolds } from "../model/airfoil";
import { geometryOf } from "../model/designFields";
import { setStudyStore } from "../storage/studyStore";
import { FLYING_WING } from "./fixtures";
import { renderDrones, testStudy } from "./renderDrones";

afterEach(() => setStudyStore(null));

it.each([
  "cruiseSpeed",
  "outboundAltitude",
  "launchElevation",
  "returnAltitude",
  "profile",
  "cruiseDatum",
  "rootChord",
])("has no cruise flow for missing or provisional %s", (field) => {
  const { draft } = testStudy(FLYING_WING);
  for (const invalid of [
    { ...draft, provisional: [field] },
    { ...draft, choices: { ...draft.choices, [field]: "" } },
  ])
    expect(wingReynolds(invalid, geometryOf(invalid))).toBeNull();
});
it("does not estimate a polar from the thickness preview and uses confirmed tip conditions", async () => {
  const study = testStudy(FLYING_WING);
  renderDrones("/design", study);
  await userEvent.click(await screen.findByText("NeuralFoil section analysis"));
  expect(await screen.findByText(/Select or enter a NACA/)).toBeVisible();
  fireEvent.change(screen.getByLabelText("NACA"), {
    target: { value: "2412" },
  });
  await userEvent.selectOptions(
    await screen.findByLabelText("Flow conditions"),
    "tipRe"
  );
  expect(screen.queryByLabelText("Mach number")).toBeNull();
  fireEvent.change(screen.getByLabelText("Ncrit"), { target: { value: "9" } });
  fireEvent.change(screen.getByLabelText("Angle of attack [°]"), {
    target: { value: "4" },
  });
  expect(await screen.findByText("Model confidence")).toBeVisible();
  expect(screen.getByText(/highest cruise leg at 100 m/)).toBeVisible();
});

it("uses the highest cruise leg without clamping an unsupported atmosphere", () => {
  const from = (returnAltitude: string) => {
    const { draft } = testStudy({
      ...FLYING_WING,
      launchElevation: "200",
      returnAltitude,
      ceiling: "12000",
    });
    return wingReynolds(draft, geometryOf(draft));
  };
  expect(from("800")?.altitudeM).toBe(1000);
  expect(from("11000")).toBeNull();
});

it("withholds the curve and links to the source of missing cruise inputs", async () => {
  const study = testStudy({ ...FLYING_WING, airfoilDesignation: "2412" });
  study.draft.provisional.push("cruiseSpeed");
  renderDrones("/design", study);
  await userEvent.click(await screen.findByText("NeuralFoil section analysis"));
  await userEvent.selectOptions(
    await screen.findByLabelText("Flow conditions"),
    "macRe"
  );
  expect(screen.getByText("cruise speed", { selector: "a" })).toHaveAttribute(
    "href",
    `/drones/${study.id}/sizing`
  );
  expect(screen.queryByText("Model confidence")).toBeNull();
});
