import { Link } from "react-router-dom";

import { isPetrol } from "../model/engine";
import { isLocked, optionLabel, readChoice } from "../model/fields";
import { LAUNCH } from "../model/launchFields";
import { LAYOUT, LIFT, LIFT_LAYOUT } from "../model/layoutFields";
import { hasLiftRotors, squaresLift, tiltsFront } from "../model/liftSystem";
import { counts, motorCount } from "../model/powerSystem";
import { useStudy } from "../state/StudyProvider";
import { CHOICE_TRACK } from "../../components/choiceOption";
import { MotorDrawing } from "./MotorDrawing";

const NAMES: Record<string, string> = {
  "1": "Single",
  "2": "Twin",
  "3": "Three motors",
  "4": "Four motors",
};

/**
 * How many motors push in cruise, as moving pictures. How the aircraft lifts
 * is chosen on Layout, so it is only named here. A tilting front pair is
 * always two, which leaves no number to choose.
 */
export function MotorCards({
  busy,
  showLiftLinks = true,
  onChoose,
}: {
  busy: boolean;
  showLiftLinks?: boolean;
  onChoose: (count: string) => void;
}) {
  const { study } = useStudy();
  const { draft } = study;
  const layout = readChoice(draft, LAYOUT) ?? "conventional";
  const vtol = readChoice(draft, LAUNCH) === "vtol";
  const lift = readChoice(draft, LIFT);
  let replaced = "";
  if (tiltsFront(draft))
    replaced =
      "The front pair also pulls in cruise, so there are no other cruise motors.";
  else if (isPetrol(draft))
    replaced = "One petrol engine turns the cruise propeller.";
  return (
    <>
      {showLiftLinks && vtol ? (
        <p className="m-0 mb-2 flex items-center justify-between gap-3 text-copy">
          Lifts with
          <Link className="text-ink underline" to={`/drones/${study.id}/layout`}>
            {lift ? optionLabel(LIFT, lift) : "Not chosen"}
          </Link>
        </p>
      ) : null}
      {showLiftLinks && hasLiftRotors(draft) ? (
        <p className="m-0 mb-2 flex items-center justify-between gap-3 text-copy">
          Lift motor layout
          <Link className="text-ink underline" to={`/drones/${study.id}/layout`}>
            {optionLabel(LIFT_LAYOUT, readChoice(draft, LIFT_LAYOUT))}
          </Link>
        </p>
      ) : null}
      {replaced ? (
        <p className="m-0 text-small text-ink-muted">{replaced}</p>
      ) : (
        <div
          role="radiogroup"
          aria-label="Cruise motors"
          className={`grid grid-cols-2 gap-1 rounded-lg p-1 ${CHOICE_TRACK}`}
        >
          {counts.map((count) => (
            <label
              key={count}
              className="motor-card relative flex cursor-pointer flex-col rounded-md p-2 text-ink-body hover:bg-studio-rule has-[:disabled]:cursor-not-allowed has-[:checked]:bg-white has-[:checked]:text-ink has-[:checked]:shadow-chosen has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink"
            >
              <input
                type="radio"
                name="motor-arrangement"
                className="sr-only"
                checked={motorCount(draft) === Number(count)}
                disabled={busy || isLocked(draft, "motorCount")}
                onChange={() => onChoose(count)}
              />
              <MotorDrawing
                layout={layout}
                drives={Number(count)}
                lift={vtol && lift === "separate" ? "separate" : null}
                square={squaresLift(draft)}
              />
              <span className="mt-1 text-small font-medium leading-tight">
                {NAMES[count]}
              </span>
            </label>
          ))}
        </div>
      )}
      {vtol ? null : (
        <p className="m-0 mt-2 text-small text-ink-muted">
          Lift motors need a vertical takeoff.{" "}
          <Link className="underline" to={`/drones/${study.id}/launch`}>
            Change the launch
          </Link>
        </p>
      )}
    </>
  );
}
