import { useId } from "react";

/**
 * Illustrative coastline, running well past the drawing on every side. Only the
 * flat shelf beneath the aircraft is a ground reference.
 */
export function AltitudeLandscape({
  ground,
  sea,
}: {
  ground: number;
  sea: number;
}) {
  const id = useId();
  const paint = (name: string) => `url(#${id}${name})`;
  const coast = Math.min(ground, sea);
  const shade = (from: number) => ({
    gradientUnits: "userSpaceOnUse" as const,
    x2: 0,
    y1: from,
    y2: 500,
  });
  return (
    <g aria-hidden="true" pointerEvents="none">
      <defs>
        <linearGradient id={id + "sky"} {...shade(0)}>
          <stop stopColor="#b6dbed" />
          <stop offset=".55" stopColor="#e6f2ed" />
          <stop offset="1" stopColor="#ffedcc" />
        </linearGradient>
        <linearGradient id={id + "water"} {...shade(sea)}>
          <stop stopColor="#479fb8" />
          <stop offset="1" stopColor="#12617d" />
        </linearGradient>
        <linearGradient id={id + "land"} {...shade(coast)}>
          <stop stopColor="#496954" />
          <stop offset="1" stopColor="#233e39" />
        </linearGradient>
        <g id={id + "pine"}>
          <path d="M-1 0V-14H1V0" fill="#3b5442" />
          <path d="M0 -42L-8 -21H-5L-11 -8H11L5 -21H8Z" fill="#315f53" />
          <path d="M0 -42L8 -21H5L11 -8H0Z" fill="#214c48" />
        </g>
      </defs>
      <rect x="-3000" y="-3000" width="6920" height="6000" fill={paint("sky")} />
      <circle cx="732" cy="100" r="54" fill="#fff6d9" opacity=".8" />
      <g fill="white" opacity=".6">
        <path d="M23 105Q30 91 60 92C70 65 116 60 127 89Q157 82 176 105Z" />
        <path d="M582 57Q596 45 611 47C632 20 666 27 674 49Q698 48 707 57Z" />
        <path d="M798 146Q818 130 841 134Q875 97 913 135Q934 131 950 146Z" />
      </g>
      <g transform={`translate(0 ${coast})`}>
        <path
          fill="#bfd4cf"
          d="M-3000 -52H0Q58 -91 122 -59T238 -32Q298 -58 380 -32T542 -19Q611 -42 667 -37T786 -60Q852 -96 920 -60H3920V230H-3000Z"
        />
        <path
          fill="#92b6ad"
          d="M-3000 -33H0Q53 -55 117 -30T242 -12Q316 -38 407 -13T571 -5Q662 -29 732 -19Q792 -16 847 -40T920 -49H3920V230H-3000Z"
        />
      </g>
      <path d={`M-3000 ${sea}H370V3000H-3000Z`} fill={paint("water")} />
      <g
        transform={`translate(0 ${sea})`}
        stroke="#c1eced"
        strokeLinecap="round"
      >
        <path d="M-3000 0H358" strokeWidth="3" />
        <path
          d="M15 11h45m15 0h16m36 5h52m33 -6h70M8 36h22m164 3h41m18 7h35M55 64h64m27 -4h30m81 2h49"
          opacity=".65"
          strokeWidth="2"
        />
      </g>
      <path
        fill={paint("land")}
        d={`M265 ${sea + 4}L298 ${coast - 6}L322 ${coast - 23}L354 ${coast - 25}L395 ${ground}H3920V3000H60Z`}
      />
      <path
        fill="#7a9a65"
        d={`M265 ${sea + 4}L298 ${coast - 6}L322 ${coast - 23}L354 ${coast - 25}L395 ${ground}H3920v11H390L346 ${coast - 13}L321 ${coast - 12}Z`}
      />
      <g transform={`translate(0 ${ground})`}>
        <path d="M395 0H3920" stroke="#294d40" strokeWidth="2" />
        <path
          d="M260 186L391 67L570 103L804 43L920 56H3920V2600H90Z"
          fill="#1c3533"
          opacity=".24"
        />
        {[408, 425, 445, 803, 821, 844, 868, 891, 912].map((x, i) => (
          <use
            key={x}
            href={"#" + id + "pine"}
            transform={`translate(${x} 0) scale(${[0.8, 1.25, 0.56, 1, 0.72, 1.6, 1.1, 1.8, 1][i]})`}
          />
        ))}
        <path d="M474 0V-45" stroke="#173d3e" strokeWidth="3" />
        <path d="M475 -45L510 -37L475 -29Z" fill="#14171a" />
        <path d="M475 -41L492 -37L475 -34Z" fill="white" />
      </g>
    </g>
  );
}
