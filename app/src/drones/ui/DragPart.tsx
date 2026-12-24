import { useState, type KeyboardEvent, type ReactNode } from "react";

import { niceStep } from "../../components/chart/niceStep";

/** Where the pointer is, in the units of the drawing it is over. */
function pointIn(part: SVGGElement, clientX: number, clientY: number) {
  const matrix = part.ownerSVGElement?.getScreenCTM();
  if (!matrix) return null;
  return new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
}

/**
 * A part of a drawing that sets a number by dragging it, or with the arrow keys
 * once focused. `onHold` runs at either end of a drag, so the drawing can keep
 * its scale still meanwhile.
 */
export function DragPart({
  label,
  text,
  value,
  min,
  max,
  step = niceStep(max / 100),
  valueAt,
  onChange,
  onHold,
  children,
}: {
  label: string;
  /** The value in words, with its unit. */
  text: string;
  value: number;
  /** One step above zero unless given. */
  min?: number;
  max: number;
  step?: number;
  /** The value that would put this part at a point of the drawing. */
  valueAt: (point: { x: number; y: number }) => number;
  onChange: (value: number) => void;
  onHold: (held: boolean) => void;
  children: ReactNode;
}) {
  const [dragging, setDragging] = useState(false);
  const set = (next: number) => {
    const rounded = Math.round(next / step) * step;
    const limited = Math.min(Math.max(rounded, min ?? step), max);
    if (limited !== value) onChange(limited);
  };
  const hold = (held: boolean) => {
    setDragging(held);
    onHold(held);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const steps: Record<string, number> = {
      ArrowUp: 1,
      ArrowRight: 1,
      ArrowDown: -1,
      ArrowLeft: -1,
      PageUp: 10,
      PageDown: -10,
    };
    const move = steps[event.key];
    if (!move) return;
    event.preventDefault();
    set(value + move * step);
  };
  return (
    <g
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min ?? step}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={text}
      className="cursor-grab touch-none select-none outline-none active:cursor-grabbing focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        hold(true);
      }}
      onPointerMove={(event) => {
        if (!dragging) return;
        const point = pointIn(event.currentTarget, event.clientX, event.clientY);
        if (point) set(valueAt(point));
      }}
      onLostPointerCapture={() => hold(false)}
    >
      {children}
    </g>
  );
}

/** The dot that shows a part can be dragged. */
export function Grip({ x, y }: { x: number; y: number }) {
  return (
    <>
      <circle cx={x} cy={y} r="22" fill="transparent" />
      <circle cx={x} cy={y} r="8" fill="#fff" stroke="#14171a" strokeWidth="2.5" />
    </>
  );
}

/** Keeps a drawing's scale still from the start of a drag to its end. */
export function useHeldScale(natural: number) {
  const [held, setHeld] = useState<number | null>(null);
  return {
    scale: held ?? natural,
    onHold: (holding: boolean) => setHeld(holding ? natural : null),
  };
}

/** One line under a drawing: what to drag, and whether it is settled. */
export function FigureNote({
  provisional,
  children,
}: {
  provisional: boolean;
  children?: ReactNode;
}) {
  if (!provisional && !children) return null;
  return (
    <p className="m-0 mt-3 text-center text-copy leading-[1.5] text-ink-muted">
      {provisional ? (
        <span className="mr-2 text-small text-accent-dark">
          PROVISIONAL
        </span>
      ) : null}
      {children}
    </p>
  );
}
