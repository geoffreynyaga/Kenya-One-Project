import type { ReactNode } from "react";

export interface DrawingLabel {
  /** A line break in the text starts a new line. */
  text: string;
  /** Position on the drawing, in meters. */
  x: number;
  y: number;
  anchor?: "start" | "middle" | "end";
}

const SHIFT = {
  start: "translate(0, -50%)",
  middle: "translate(-50%, -50%)",
  end: "translate(-100%, -50%)",
};

/** A drawing in meters, with its labels at reading size over it. */
export function Drawing({
  label,
  box: [left, top, width, height],
  labels,
  children,
}: {
  label: string;
  box: [left: number, top: number, width: number, height: number];
  labels: DrawingLabel[];
  children: ReactNode;
}) {
  return (
    <div className="relative">
      <svg
        aria-label={label}
        className="block w-full"
        role="img"
        viewBox={`${left} ${top} ${width} ${height}`}
      >
        {children}
      </svg>
      {labels.map(({ text, x, y, anchor = "middle" }) => (
        <span
          key={`${text} ${x} ${y}`}
          className="absolute whitespace-pre px-1 text-small text-ink-body"
          style={{
            insetInlineStart: `${((x - left) / width) * 100}%`,
            insetBlockStart: `${((y - top) / height) * 100}%`,
            transform: SHIFT[anchor],
          }}
        >
          {text}
        </span>
      ))}
    </div>
  );
}

/** An outline that keeps its width at any scale. */
export const LINE = {
  fill: "none",
  stroke: "currentColor",
  vectorEffect: "non-scaling-stroke",
} as const;
