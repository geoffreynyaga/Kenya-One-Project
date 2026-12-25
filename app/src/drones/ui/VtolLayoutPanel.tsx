import { useMemo } from "react";
import { CHOICE_OPTION, CHOICE_TRACK } from "../../components/choiceOption";
import { boomPairs } from "../model/boom";
import type { Geometry } from "../model/designFields";
import { ruledOut } from "../model/engine";
import {
  coordinate,
  keyFor,
  positiveMm,
  type Part,
} from "../model/equipment";
import {
  isLocked,
  optionLabel,
  readChoice,
  readText,
  toText,
  type ChoiceField,
} from "../model/fields";
import { LIFT, LIFT_LAYOUT } from "../model/layoutFields";
import { squaresLift } from "../model/liftSystem";
import { outlinesOf, type Point } from "../model/mesh";
import { useStudy } from "../state/StudyProvider";
import { Button, VALUE_INPUT } from "./controls";
import { HoverBalance } from "./HoverBalance";
import { MotorCards } from "./MotorCards";
import { Slider } from "./Slider";
import { PanelSection } from "./StepFrame";

const LIFT_MODES: ChoiceField = {
  ...LIFT,
  options: LIFT.options.filter(({ value }) =>
    ["separate", "tilt"].includes(value)
  ),
};

function ToggleRow({
  field,
  value,
  disabled,
  onChange,
}: {
  field: ChoiceField;
  value: string | null;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const { draft } = useStudy().study;
  const refusal = (option: string) => ruledOut(draft, field.id, option);
  return (
    <div className="mb-2.5 flex flex-col gap-1.5">
      <span id={`vtol-${field.id}-label`} className="text-copy text-ink">
        {field.label}
      </span>
      <div
        role="group"
        aria-labelledby={`vtol-${field.id}-label`}
        className={`grid grid-cols-2 gap-0.5 rounded-md p-0.5 ${CHOICE_TRACK}`}
      >
        {field.options.map((option) => (
          <button
            key={option.value}
            type="button"
            disabled={disabled || refusal(option.value) !== null}
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className={`min-h-[32px] rounded px-2 py-1 text-small focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60 ${CHOICE_OPTION}`}
          >
            {optionLabel(field, option.value)}
          </button>
        ))}
      </div>
      {field.options.map(({ value: option }) =>
        refusal(option) ? (
          <p key={option} className="m-0 text-small text-ink-muted">
            {refusal(option)}
          </p>
        ) : null
      )}
    </div>
  );
}

/** VTOL lift arrangement, cruise motor layout, rotor dimensions and hover balance. */
export function VtolLayoutPanel({
  geometry,
  parts,
  cg,
  massKg,
  busy,
  onChooseMotors,
  write,
  resetPositions,
}: {
  geometry: Geometry;
  parts: Part[];
  cg: Point | null;
  massKg: number | null;
  busy: boolean;
  onChooseMotors: (count: string) => void;
  write: (changes: Record<string, string>) => void;
  resetPositions: (keys: string[]) => void;
}) {
  const { draft } = useStudy().study;
  const square = squaresLift(draft);
  const pairs = boomPairs(parts);
  const bounds = useMemo(() => {
    const points = outlinesOf(geometry).flat();
    const xs = points.map(([x]) => x);
    const { body } = geometry;
    if (body) xs.push(body.noseX, body.noseX + body.length);
    const half = Math.max(0, ...points.map(([, y]) => Math.abs(y)));
    return {
      minX: Math.floor(Math.min(...xs) * 1000),
      maxX: Math.ceil(Math.max(...xs) * 1000),
      maxY: Math.ceil(half * 1000),
    };
  }, [geometry]);

  const [leftBoom, rightBoom] = pairs;
  const frontLeft = leftBoom?.[0];
  const rearLeft = leftBoom?.[1];
  const frontRight = rightBoom?.[0];
  const rearRight = rightBoom?.[1];

  const frontLeftKey = frontLeft ? keyFor(frontLeft.id, "x") : "";
  const frontRightKey = frontRight ? keyFor(frontRight.id, "x") : "";
  const rearLeftKey = rearLeft ? keyFor(rearLeft.id, "x") : "";
  const rearRightKey = rearRight ? keyFor(rearRight.id, "x") : "";
  const leftYKey = rearLeft ? keyFor(rearLeft.id, "y") : "";
  const rightYKey = rearRight ? keyFor(rearRight.id, "y") : "";

  const frontValue = frontLeft
    ? (draft.choices[frontLeftKey] ?? toText(frontLeft.point[0] * 1000, 1))
    : "";
  const rearValue = rearLeft
    ? (draft.choices[rearLeftKey] ?? toText(rearLeft.point[0] * 1000, 1))
    : "";
  const boomValue = rearRight
    ? (draft.choices[rightYKey] ??
      toText(Math.abs(rearRight.point[1]) * 1000, 1))
    : "";

  const frontReading = readText(frontValue, coordinate);
  const rearReading = readText(rearValue, coordinate);
  const boomReading = readText(boomValue, positiveMm);
  const frontAt = frontReading.status === "ok" ? frontReading.value : null;
  const rearAt = rearReading.status === "ok" ? rearReading.value : null;
  const boomAt = boomReading.status === "ok" ? boomReading.value : null;

  const frontLocked =
    isLocked(draft, frontLeftKey) || isLocked(draft, frontRightKey);
  const rearLocked =
    isLocked(draft, rearLeftKey) || isLocked(draft, rearRightKey);
  const boomLocked =
    isLocked(draft, leftYKey) || isLocked(draft, rightYKey);

  const editableKeys = [
    frontLeftKey,
    frontRightKey,
    rearLeftKey,
    rearRightKey,
    leftYKey,
    rightYKey,
  ].filter(Boolean);
  const hasManual = editableKeys.some(
    (key) => Boolean(draft.choices[key]?.trim()) && !isLocked(draft, key)
  );

  const frontMm = frontLeft ? frontLeft.point[0] * 1000 : null;
  const rearMm = rearLeft ? rearLeft.point[0] * 1000 : null;
  const boomOutMm = rearRight ? Math.abs(rearRight.point[1]) * 1000 : null;
  const cgMm = cg ? cg[0] * 1000 : null;
  const frontArmMm =
    cgMm !== null && frontMm !== null ? cgMm - frontMm : null;
  const rearArmMm = cgMm !== null && rearMm !== null ? rearMm - cgMm : null;

  const setFront = (raw: string) =>
    write({ [frontLeftKey]: raw, [frontRightKey]: raw });
  const setRear = (raw: string) =>
    write({ [rearLeftKey]: raw, [rearRightKey]: raw });
  const setBoom = (raw: string) => {
    const parsed = readText(raw, positiveMm);
    const leftRaw = parsed.status === "ok" ? toText(-parsed.value, 2) : raw;
    write({ [leftYKey]: leftRaw, [rightYKey]: raw });
  };

  const canCentreOnCg =
    cgMm !== null &&
    frontMm !== null &&
    rearMm !== null &&
    frontArmMm !== null &&
    rearArmMm !== null &&
    !frontLocked &&
    !rearLocked &&
    Math.abs(frontArmMm - rearArmMm) >= 1;

  const centreOnCg = () => {
    if (cgMm === null || frontMm === null || rearMm === null) return;
    const arm = Math.max(
      Math.abs(rearMm - frontMm) / 2,
      cgMm - frontMm,
      rearMm - cgMm
    );
    const nextFront = toText(cgMm - arm, 1);
    const nextRear = toText(cgMm + arm, 1);
    write({
      [frontLeftKey]: nextFront,
      [frontRightKey]: nextFront,
      [rearLeftKey]: nextRear,
      [rearRightKey]: nextRear,
    });
  };

  return (
    <>
      <PanelSection title="VTOL layout">
        <ToggleRow
          field={LIFT_MODES}
          value={readChoice(draft, LIFT)}
          disabled={isLocked(draft, LIFT.id)}
          onChange={(value) => write({ [LIFT.id]: value })}
        />
        <ToggleRow
          field={LIFT_LAYOUT}
          value={readChoice(draft, LIFT_LAYOUT)}
          disabled={isLocked(draft, LIFT_LAYOUT.id)}
          onChange={(value) => write({ [LIFT_LAYOUT.id]: value })}
        />
        <div className="mt-3">
          <MotorCards
            busy={busy}
            showLiftLinks={false}
            onChoose={onChooseMotors}
          />
        </div>
      </PanelSection>

      {frontLeft && rearLeft && frontRight && rearRight ? (
        <PanelSection title="Lift rotor dimensions">
          <div className="py-1">
            {square ? (
              <>
                <p className="m-0 flex items-baseline justify-between gap-3 text-copy">
                  <span>
                    Boom from centre <span className="text-ink-muted">mm</span>
                  </span>
                  <span className="font-medium text-ink">
                    {boomOutMm !== null ? toText(boomOutMm, 1) : ""}
                  </span>
                </p>
                <p className="m-0 mt-0.5 text-small text-ink-muted">
                  Half the front-to-rear spacing in X layout.
                </p>
              </>
            ) : (
              <>
                <label className="flex items-baseline justify-between gap-3 text-copy">
                  <span>
                    Boom from centre <span className="text-ink-muted">mm</span>
                  </span>
                  <input
                    className={VALUE_INPUT}
                    disabled={boomLocked}
                    value={boomValue}
                    inputMode="decimal"
                    aria-invalid={boomAt === null}
                    onChange={(event) => setBoom(event.target.value)}
                  />
                </label>
                {boomAt !== null && !boomLocked ? (
                  <Slider
                    aria-label="Boom from centre slider"
                    min={0}
                    max={Math.max(bounds.maxY, boomAt)}
                    step={1}
                    value={boomAt}
                    onChange={(event) => setBoom(event.target.value)}
                  />
                ) : null}
              </>
            )}
          </div>

          <div className="py-1">
            <label className="flex items-baseline justify-between gap-3 text-copy">
              <span>
                Front motors <span className="text-ink-muted">mm</span>
              </span>
              <input
                className={VALUE_INPUT}
                disabled={frontLocked}
                value={frontValue}
                inputMode="decimal"
                aria-invalid={frontAt === null}
                onChange={(event) => setFront(event.target.value)}
              />
            </label>
            {frontAt !== null && !frontLocked ? (
              <Slider
                aria-label="Front motors slider"
                min={Math.min(bounds.minX, frontAt)}
                max={Math.max(bounds.maxX, frontAt)}
                step={1}
                value={frontAt}
                onChange={(event) => setFront(event.target.value)}
              />
            ) : null}
          </div>

          <div className="py-1">
            <label className="flex items-baseline justify-between gap-3 text-copy">
              <span>
                Rear motors <span className="text-ink-muted">mm</span>
              </span>
              <input
                className={VALUE_INPUT}
                disabled={rearLocked}
                value={rearValue}
                inputMode="decimal"
                aria-invalid={rearAt === null}
                onChange={(event) => setRear(event.target.value)}
              />
            </label>
            {rearAt !== null && !rearLocked ? (
              <Slider
                aria-label="Rear motors slider"
                min={Math.min(bounds.minX, rearAt)}
                max={Math.max(bounds.maxX, rearAt)}
                step={1}
                value={rearAt}
                onChange={(event) => setRear(event.target.value)}
              />
            ) : null}
          </div>

          <p className="m-0 mt-1 text-small text-ink-muted">
            Fore and aft from the wing root leading edge. Set front and rear
            independently to balance around the CG.
          </p>

          <dl className="m-0 mt-3 flex flex-col gap-1 border-t border-studio-fill pt-2.5 text-small [&>div]:flex [&>div]:justify-between [&>div]:gap-3 [&_dd]:m-0 [&_dd]:font-medium [&_dt]:text-ink-muted">
            {boomOutMm !== null ? (
              <div>
                <dt>Left to right</dt>
                <dd className="text-ink">{toText(2 * boomOutMm, 0)} mm</dd>
              </div>
            ) : null}
            {frontMm !== null && rearMm !== null ? (
              <div>
                <dt>Front to rear</dt>
                <dd className="text-ink">{toText(rearMm - frontMm, 0)} mm</dd>
              </div>
            ) : null}
            {frontArmMm !== null ? (
              <div>
                <dt>Front to CG</dt>
                <dd
                  className={
                    frontArmMm <= 0 ? "text-accent-dark" : "text-ink"
                  }
                >
                  {toText(frontArmMm, 0)} mm
                </dd>
              </div>
            ) : null}
            {rearArmMm !== null ? (
              <div>
                <dt>CG to rear</dt>
                <dd
                  className={rearArmMm <= 0 ? "text-accent-dark" : "text-ink"}
                >
                  {toText(rearArmMm, 0)} mm
                </dd>
              </div>
            ) : null}
          </dl>

          {canCentreOnCg || hasManual ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {canCentreOnCg ? (
                <Button onClick={centreOnCg}>Centre booms on CG</Button>
              ) : null}
              {hasManual ? (
                <Button
                  onClick={() =>
                    resetPositions(
                      editableKeys.filter((key) => !isLocked(draft, key))
                    )
                  }
                >
                  Reset suggested positions
                </Button>
              ) : null}
            </div>
          ) : null}
        </PanelSection>
      ) : null}

      <HoverBalance parts={parts} cg={cg} massKg={massKg} />
    </>
  );
}
