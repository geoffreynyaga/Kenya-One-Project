/*
 * The tail arm, settled before the control surfaces because the elevator and
 * the rudder are both sized against it.
 */
import type { ReactNode } from "react";

import { SheetChart } from "../../../components/chart/SheetChart";
import { Choice } from "../../../components/sheet/Choice";
import { DataTable } from "../../../components/sheet/DataTable";
import { NumberEntry, ResetButton } from "../../../components/sheet/EntryRow";
import { Hint } from "../../../components/sheet/Hint";
import { InputSection } from "../../../components/sheet/InputSection";
import { Figure, Notes, Panel } from "../../../components/sheet/Panel";
import { QUIET_BUTTON } from "../../../components/sheet/quietButton";
import { CarriedList } from "../../../components/sheet/SheetEntry";
import { Attention, SheetFrame } from "../../../components/sheet/SheetFrame";
import { UntilDrawnTag } from "../../../components/sheet/UntilDrawnTag";
import {
  RAYMER_ARM_FRACTIONS,
  isShortCoupled,
  wettedAreaCurve,
} from "../../../domain/tailSizing";
import { TailArmGuide, TailVolumeGuide } from "./TailArmGuides";
import TailGeometry from "./TailGeometry";
import { TailArmView, useTailArmSheet } from "./useTailArmSheet";

const nf = (value: number, digits = 2) =>
  Number.isFinite(value)
    ? new Intl.NumberFormat("en-US", {
        maximumFractionDigits: digits,
        minimumFractionDigits: digits,
      }).format(value)
    : "—";

const METHOD_COLUMNS = [
  { id: "method", header: "Method" },
  { id: "use", header: <span className="sr-only">Use</span> },
  { id: "arm", header: "Arm,\u00a0m" },
  { id: "tailplane", header: "Tailplane,\u00a0m²" },
  { id: "fin", header: "Fin,\u00a0m²" },
  { id: "wetted", header: "Wetted\u00a0area,\u00a0m²" },
];

const ENGINE_LAYOUTS = RAYMER_ARM_FRACTIONS.map(({ key, label }) => ({
  value: key,
  label,
}));

export default function TailArm() {
  const sheet = useTailArmSheet();
  const { inputs, methods, chosen, view, carriedArm } = sheet;

  const set = (field: keyof TailArmView) => (next: number) =>
    sheet.setField(field, next as never);

  // Before a method is chosen the figures show the conventional tail.
  const shown =
    chosen ?? methods.find((method) => method.key === "combined") ?? methods[0];
  const { arm, wettedArea } = shown.result;
  const armRange: [number, number] = [Math.max(arm * 0.25, 0.5), arm * 2.2];
  const curve = wettedAreaCurve(inputs, "both", armRange[0], armRange[1], 120);
  const arms = curve.map((point) => point.arm);

  const volumeFamily = [0.5, 0.6, 0.7, 0.8, 0.9, 1.0].map((htVolume) => {
    const points = wettedAreaCurve(
      { ...inputs, htVolume },
      "both",
      armRange[0],
      armRange[1],
      120
    );
    const minimum = points.reduce((best, point) =>
      point.wettedArea < best.wettedArea ? point : best
    );
    return { htVolume, points, minimum };
  });

  const area = (value: number | undefined) =>
    value === undefined ? null : `${nf(value)} m²`;
  const moved = chosen && Math.abs(arm - carriedArm) >= 0.005;

  let attention: ReactNode = null;
  if (!chosen)
    attention = (
      <Attention title="Choose a method">
        Elevator and Rudder use a tail arm of{" "}
        {`${nf(carriedArm)}\u00a0m`} until then.
      </Attention>
    );
  else if (moved)
    attention = (
      <Attention
        title={`Later sheets still use ${nf(carriedArm)} m`}
        action={`Use ${nf(arm)} m`}
        onAction={() => sheet.carryForward(chosen.key)}
      />
    );

  return (
    <SheetFrame
      title={
        chosen ? `The tail sits ${nf(arm)} m behind the wing` : "Tail arm"
      }
      note={
        chosen
          ? "Measured from the quarter chord of the wing to the quarter chord of the tail."
          : undefined
      }
      attention={attention}
      results={[
        { label: "Tail arm", value: chosen ? `${nf(arm)} m` : null },
        {
          label: "Tailplane area",
          value: area(chosen?.result.horizontal?.area),
        },
        { label: "Fin area", value: area(chosen?.result.vertical?.area) },
        {
          label: "Wetted area",
          value: area(chosen?.result.wettedArea),
          hint: { body: "The tail cone plus both faces of both surfaces." },
        },
      ]}
      entries={
        <>
          <InputSection
            open={view.openSections.volumes}
            title="Tail volumes"
            onToggle={(open) => sheet.toggleSection("volumes", open)}
          >
            <NumberEntry
              id="tail-htVolume"
              onChange={set("htVolume")}
              spec={{
                label: "Tailplane volume",
                guide: <TailVolumeGuide />,
                body: "Tailplane area times its arm, over wing area times mean chord. It starts at the usual value for this class of aircraft.",
                typical:
                  "0.5 for a sailplane or homebuilt, 0.7 for a single-engine light aircraft, 1.0 for a transport.",
                tex: String.raw`V_{HT} = \frac{L_{HT} \cdot S_{HT}}{c_{REF} \cdot S_{REF}}`,
                cite: "Gudmundsson Table 11-4",
              }}
              value={view.htVolume}
            />
            <NumberEntry
              id="tail-vtVolume"
              onChange={set("vtVolume")}
              spec={{
                label: "Fin volume",
                guide: <TailVolumeGuide />,
                body: "Fin area times its arm, over wing area times span. It divides by the span, not the chord.",
                typical: "0.02 to 0.09 across the classes of aircraft in the table.",
                tex: String.raw`V_{VT} = \frac{L_{VT} \cdot S_{VT}}{b_{REF} \cdot S_{REF}}`,
                cite: "Gudmundsson Table 11-4",
              }}
              value={view.vtVolume}
            />
          </InputSection>
          <InputSection
            open={view.openSections.tails}
            title="Tail shape and layout"
            onToggle={(open) => sheet.toggleSection("tails", open)}
          >
            <NumberEntry
              id="tail-htAspectRatio"
              onChange={set("htAspectRatio")}
              spec={{
                label: "Tailplane aspect ratio",
                body: "Sets the span and chord of the tailplane for the area it needs.",
                typical: "3 to 5 on a conventional tailplane.",
              }}
              value={view.htAspectRatio}
            />
            <NumberEntry
              id="tail-vtAspectRatio"
              onChange={set("vtAspectRatio")}
              spec={{
                label: "Fin aspect ratio",
                body: "Sets the height and chord of the fin. Fins have a much lower aspect ratio than tailplanes.",
                typical: "1.2 to 2.0.",
              }}
              value={view.vtAspectRatio}
            />
            <NumberEntry
              id="tail-kc"
              onChange={set("kc")}
              spec={{
                label: "Correction factor",
                body: "Used by the method that leaves the fin out. It allows for a rear fuselage that is not a true cone, and it only makes the arm longer.",
                typical:
                  "1.0 for a true cone, 1.1 for a single-engine propeller aircraft, 1.4 for a transport that is mostly cylinder.",
                tex: "K_c",
                cite: "Sadraey Eq. (6.47)",
              }}
              value={view.kc}
            />
            <Choice
              label="Engine layout"
              options={ENGINE_LAYOUTS}
              value={view.armFractionKey}
              onChange={(key) => sheet.setField("armFractionKey", key)}
            />
          </InputSection>
          <InputSection
            open={view.openSections.cone}
            title="Fuselage"
            onToggle={(open) => sheet.toggleSection("cone", open)}
          >
            <CarriedList
              prefix="tail"
              specs={[
                {
                  label: "Fuselage length",
                  unit: "m",
                  untilDrawn: "fuselageLengthM",
                  body: "Used only by the method that takes a share of this length.",
                  value: nf(sheet.fuselageLength),
                  resolved: true,
                  tag: <UntilDrawnTag quantity="fuselageLengthM" />,
                },
                {
                  label: "Radius at the wing",
                  unit: "m",
                  untilDrawn: "tailConeRootRadiusM",
                  body: "Half the fuselage depth at the wing quarter chord, where the tail cone starts.",
                  cite: "Gudmundsson Fig. 11-57",
                  value: nf(inputs.rootRadius),
                  resolved: true,
                  tag: <UntilDrawnTag quantity="tailConeRootRadiusM" />,
                },
                {
                  label: "Radius at the tail",
                  unit: "m",
                  untilDrawn: "tailConeTipRadiusM",
                  body: "Half the fuselage depth where the tail attaches.",
                  cite: "Gudmundsson Fig. 11-57",
                  value: nf(inputs.tipRadius),
                  resolved: true,
                  tag: <UntilDrawnTag quantity="tailConeTipRadiusM" />,
                },
              ]}
            />
          </InputSection>
          <InputSection
            open={view.openSections.carried}
            title="From other sheets"
            onToggle={(open) => sheet.toggleSection("carried", open)}
          >
            <CarriedList
              prefix="tail"
              specs={[
                {
                  label: "Wing area",
                  unit: "m²",
                  body: "The reference area of both tail volumes.",
                  value: nf(inputs.wingArea),
                  resolved: true,
                },
                {
                  label: "Mean chord",
                  unit: "m",
                  body: "The length the tailplane volume divides by.",
                  value: nf(inputs.meanChord),
                  resolved: true,
                },
                {
                  label: "Wingspan",
                  unit: "m",
                  body: "The length the fin volume divides by.",
                  value: nf(inputs.span),
                  resolved: true,
                },
              ]}
            />
          </InputSection>
          <ResetButton onClick={sheet.reset}>Reset entries</ResetButton>
        </>
      }
    >
      <Panel
        flush
        title="Ways to place the tail"
        hint={{
          body: "Every method meets the same tail volumes, and every row counts the tail cone and both faces of both surfaces at its own arm. Choose one and keep to it. Do not average them.",
          guide: <TailArmGuide />,
        }}
      >
        <DataTable
          columns={METHOD_COLUMNS}
          rows={methods.map(({ key, label, cite, because, result }) => ({
            id: key,
            chosen: chosen?.key === key,
            cells: {
              method: (
                <>
                  <span className="flex items-center gap-2 font-medium text-ink">
                    {label}
                    <Hint
                      inputId={`tail-method-${key}`}
                      spec={{ label, body: because, cite }}
                    />
                  </span>
                  <span className="block min-w-[220px] max-w-[52ch] text-small font-normal text-ink-muted">
                    {because}
                  </span>
                </>
              ),
              arm: nf(result.arm),
              tailplane: result.horizontal ? nf(result.horizontal.area) : "—",
              fin: result.vertical ? nf(result.vertical.area) : "—",
              wetted: nf(result.wettedArea),
              use:
                chosen?.key === key ? (
                  "In use"
                ) : (
                  <button
                    aria-label={`Use ${label.toLowerCase()}`}
                    className={QUIET_BUTTON}
                    type="button"
                    onClick={() => sheet.carryForward(key)}
                  >
                    Use
                  </button>
                ),
            },
          }))}
        />
      </Panel>

      <Notes
        idPrefix="tail"
        warnings={
          chosen && isShortCoupled(arm, inputs.meanChord)
            ? [
                {
                  key: "short",
                  severity: "check",
                  message:
                    "The arm is under three mean chords, which Sadraey calls short-coupled. It is allowed, but the tailplane has to be large and the elevator has less leverage.",
                },
              ]
            : []
        }
      />

      <TailGeometry
        arm={arm}
        result={shown.result}
        rootRadius={inputs.rootRadius}
        tipRadius={inputs.tipRadius}
        wingChord={inputs.meanChord}
        wingSpan={inputs.span}
      />

      <div className="grid gap-6 xl:grid-cols-2">
        <Figure
          id="tail-wetted-curve"
          title="Wetted area by tail arm"
          body="A longer arm needs a longer tail cone and smaller surfaces. The total is least where the two balance."
          cite="Gudmundsson Fig. 11-59"
        >
          <SheetChart
            label="Wetted area of the tail cone, of the tailplane and fin, and in total, against the tail arm"
            x="Tail arm, m"
            y="Wetted area, m²"
            lines={[
              {
                name: "Total",
                x: arms,
                y: curve.map((point) => point.wettedArea),
                main: true,
              },
              {
                name: "Tail cone",
                x: arms,
                y: curve.map((point) => point.coneArea),
              },
              {
                name: "Surfaces",
                x: arms,
                y: curve.map((point) => 2 * point.htArea + 2 * point.vtArea),
              },
              {
                name: `${nf(arm)} m`,
                x: [arm, arm],
                y: [0, wettedArea],
                marker: true,
              },
            ]}
            points={[{ name: "", x: arm, y: wettedArea, main: true }]}
          />
        </Figure>
        <Figure
          id="tail-volume-family"
          title="Least wetted area by tailplane volume"
          body="Total wetted area for tailplane volumes from 0.5 to 1.0. A larger volume moves the least area to a longer arm."
          cite="Gudmundsson Fig. 11-60"
        >
          <SheetChart
            label="Total wetted area against the tail arm for six tailplane volumes, with a line through the least area of each"
            x="Tail arm, m"
            y="Wetted area, m²"
            lines={[
              ...volumeFamily.map(({ htVolume, points }) => ({
                name: `Volume ${htVolume.toFixed(1)}`,
                x: points.map((point) => point.arm),
                y: points.map((point) => point.wettedArea),
              })),
              {
                name: "Least",
                x: volumeFamily.map(({ minimum }) => minimum.arm),
                y: volumeFamily.map(({ minimum }) => minimum.wettedArea),
                main: true,
              },
            ]}
          />
        </Figure>
      </div>
    </SheetFrame>
  );
}
