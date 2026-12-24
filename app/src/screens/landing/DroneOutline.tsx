export type DroneShape = "blended-wing" | "vtol" | "tail-sitter" | "fixed-wing";

const BODY =
  "M35 15V8q3-5 6 0v7M35 21v7l2 9h2l2-9v-7M3 15h70v6H3zM29 37h18v4H29z";

/** A drone seen from above with its nose up. */
export function DroneOutline({
  shape,
  className,
}: {
  shape: DroneShape;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 76 44"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    >
      {shape === "blended-wing" ? (
        <path d="M38 6 46 14 73 30 73 35 50 31 46 38 30 38 26 31 3 35 3 30 30 14ZM32 3.5h12M38 3.5V6" />
      ) : null}
      {shape === "tail-sitter" ? (
        <path d="M38 9 73 25 73 34 38 27 3 34 3 25ZM24 15.5V9M52 15.5V9M17 9h14M45 9h14" />
      ) : null}
      {shape === "vtol" || shape === "fixed-wing" ? <path d={BODY} /> : null}
      {shape === "fixed-wing" ? <path d="M32 2.5h12" /> : null}
      {shape === "vtol" ? (
        <>
          <path d="M22 11v14M54 11v14" />
          {[22, 54].map((x) =>
            [7, 29].map((y) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="4.5" />
            ))
          )}
        </>
      ) : null}
    </svg>
  );
}
