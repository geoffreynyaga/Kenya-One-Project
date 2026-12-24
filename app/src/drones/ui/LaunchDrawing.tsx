import type { ReactNode } from "react";

const AIRCRAFT = (
  <>
    <path
      fill="#fdfcfa"
      d="M-83 -24L-66 -22L-47 -6L26 -10Q62 -11 86 2Q72 13 25 12L-72 4Z"
    />
    <path fill="#dcdad4" d="M-30 2L47 -1L-11 18L-58 14Z" />
    <path fill="#fff" d="M29 -8L47 -6L65 0H25Z" />
  </>
);
const ARROW = { stroke: "#14171a", strokeWidth: 1.6 };

const SCENES: Record<string, ReactNode> = {
  hand: (
    <>
      <path
        fill="#d9d6cd"
        d="M18 160L87 100L100 70Q105 64 110 71L108 92L141 81Q154 82 146 91L112 117L95 122L65 160Z"
      />
      <path d="M58 123L87 148" />
      <g transform="translate(157 62) rotate(-16)">{AIRCRAFT}</g>
      <path {...ARROW} d="M204 25L269 8L259 21M269 8L251 5" />
    </>
  ),
  catapult: (
    <>
      <path
        strokeWidth="5"
        d="M34 129L266 65M50 125V142M216 80L247 142M205 83L165 142M24 142H275"
      />
      <g transform="translate(140 80) rotate(-15)">{AIRCRAFT}</g>
      <path {...ARROW} d="M199 40L265 21L255 34M265 21L249 17" />
    </>
  ),
  wheels: (
    <>
      <path d="M12 135H288M130 90L111 120M130 90L146 120M213 90L216 120" />
      <g transform="translate(153 79)">{AIRCRAFT}</g>
      <g fill="#fff" strokeWidth="5">
        <circle cx="111" cy="122" r="11" />
        <circle cx="146" cy="122" r="11" />
        <circle cx="216" cy="124" r="9" />
      </g>
      <path {...ARROW} d="M228 52H282L270 45M282 52L270 59" />
    </>
  ),
  vtol: (
    <>
      <path d="M40 142H260M72 142V134H228V142M95 64V42M205 64V42" />
      <path strokeWidth="5" d="M51 41H139M161 41H249" />
      <path
        stroke="#8d9299"
        strokeDasharray="6 6"
        d="M85 85V125M215 85V125M105 85V115M195 85V115"
      />
      <g transform="translate(150 68)">{AIRCRAFT}</g>
      <path {...ARROW} d="M150 51V10L140 21M150 10L160 21" />
    </>
  ),
};

/** Shows the launch method only. Carries no scale and no performance claim. */
export function LaunchDrawing({ method }: { method: string }) {
  return (
    <svg
      viewBox="0 0 300 165"
      aria-hidden="true"
      data-launch={method}
      fill="none"
      stroke="#14171a"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
      className="mb-3 block h-auto w-full"
    >
      {SCENES[method]}
    </svg>
  );
}
