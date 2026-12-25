import type { ReactNode } from "react";

const WING = "#dcdad4";

/** The right-hand half of each layout. The left half is its mirror image. */
const HALVES: Record<string, ReactNode> = {
  "flying-wing": <path d="M0 34L118 92V106L104 108L0 88" />,
  bwb: (
    <>
      <path fill={WING} d="M32 62L122 102V113L40 110Z" />
      <path d="M0 18Q18 24 32 62L40 110Q20 120 0 120" />
    </>
  ),
  canard: (
    <>
      <path fill={WING} d="M9 34L44 42V50L9 52M9 84L120 98V110L9 114" />
      <path d="M0 10Q9 20 9 44V118L4 130H0" />
    </>
  ),
  conventional: (
    <>
      <path fill={WING} d="M10 50L122 55V70L10 74M7 112L42 116V127L5 128" />
      <path d="M0 10Q10 20 10 44V74L5 130H0" />
    </>
  ),
};

/** Arrangement of surfaces only. The proportions are not a design. */
export function LayoutDrawing({
  layout,
  children,
}: {
  layout: string;
  /** Marks over the aircraft. They get room above and below it. */
  children?: ReactNode;
}) {
  const half = HALVES[layout];
  return (
    <svg
      viewBox={children ? "-135 -4 270 160" : "-150 0 300 142"}
      aria-hidden="true"
      data-layout={layout}
      fill="#fdfcfa"
      stroke="#14171a"
      strokeWidth="1.8"
      strokeLinejoin="round"
      className={`block h-auto w-full ${children ? "" : "mb-3"}`}
    >
      {half}
      <g transform="scale(-1 1)">{half}</g>
      <path
        d="M0 2V140"
        stroke="#c9c4ba"
        strokeWidth=".8"
        strokeDasharray="6 4"
      />
      {children}
    </svg>
  );
}
