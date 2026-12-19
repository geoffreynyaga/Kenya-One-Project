import type { ReactNode } from "react";

function Aircraft({ x, y, angle = 0 }: { x: number; y: number; angle?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path
        fill="#e8452b"
        stroke="#14171a"
        strokeWidth="1.6"
        d="M23 0Q21 -4 10 -4H5L-4 -23H-10L-6 -4L-16 -3L-20 -10H-24L-22 0L-24 10H-20L-16 3L-6 4L-10 23H-4L5 4H10Q21 4 23 0Z"
      />
      <path d="M8 -2Q16 0 8 2Z" fill="white" stroke="none" />
    </g>
  );
}

function Launch({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 56)`} stroke="#14171a">
      <circle r="12" fill="#f4f3ef" />
      <circle r="4" fill="#14171a" />
    </g>
  );
}

function Site({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 56)`} stroke="#14171a">
      <path d="M-7 0H7M0 0V-24L17 -18L0 -12" fill="#d9d6cd" />
    </g>
  );
}

const routes: Record<string, ReactNode> = {
  return: (
    <>
      <path d="M30 56C65 13 218 13 261 56" />
      <path d="M261 56C218 99 65 99 30 56" strokeDasharray="6 6" />
      <path d="M148 81L136 88L148 95" />
      <Launch x={30} />
      <Site x={261} />
      <Aircraft x={142} y={24} />
    </>
  ),
  "station-return": (
    <>
      <path d="M30 56Q65 25 191 25" />
      <path d="M191 87Q65 87 30 56" strokeDasharray="6 6" />
      <path d="M107 77L94 82L105 91" />
      <ellipse cx="221" cy="56" rx="54" ry="38" />
      <path d="M266 57L274 68L281 55" />
      <Launch x={30} />
      <Site x={216} />
      <Aircraft x={103} y={30} angle={-8} />
    </>
  ),
  "one-way": (
    <>
      <path d="M30 56H261M234 48L246 56L234 64" />
      <Launch x={30} />
      <Site x={261} />
      <Aircraft x={142} y={56} />
    </>
  ),
  overhead: (
    <>
      <ellipse cx="150" cy="56" rx="88" ry="32" />
      <path d="M156 81L144 88L156 95" />
      <Launch x={150} />
      <Aircraft x={150} y={24} />
    </>
  ),
};

/** Schematic routes viewed from above. The card text supplies the accessible description. */
export function FlightProfileDrawing({ profile }: { profile: string }) {
  return (
    <svg
      aria-hidden="true"
      data-profile={profile}
      viewBox="0 -6 300 118"
      className="mb-2 block w-full max-h-28 self-center"
      fill="none"
      stroke="#b7361f"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {routes[profile]}
    </svg>
  );
}
