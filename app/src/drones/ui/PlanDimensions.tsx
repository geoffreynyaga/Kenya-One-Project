import { useRef, useState } from "react";

import { FIN, TAILPLANE, type Geometry } from "../model/designFields";
import {
  isLocked,
  readText,
  toText,
  writeChoices,
  type NumberField,
} from "../model/fields";
import { useStudy } from "../state/StudyProvider";
import { SELECT } from "./controls";

interface Edit {
  field: NumberField;
  text: string;
  gap?: boolean;
}

export function usePlanDimensions(geometry: Geometry) {
  const {
    study: { draft },
    update,
  } = useStudy();
  const [edit, setEdit] = useState<Edit | null>(null);
  const drag = useRef<{ start: number; factor: number } | null>(null);
  const fin = geometry.surfaces.find((part) => part.id === FIN.id);
  const tail = geometry.surfaces.find((part) => part.id === TAILPLANE.id);
  const gapMode = edit?.field === TAILPLANE.position && !!edit.gap;
  const linked = edit?.field === TAILPLANE.position && tail && fin;
  const reading = edit && readText(edit.text, edit.field.schema);
  const root = geometry.wing?.stations[0].chord ?? 0;
  const position =
    reading?.status === "ok" ? reading.value + (edit?.gap ? root : 0) : null;
  const locked = (field: NumberField) =>
    isLocked(draft, field.id) ||
    (field === TAILPLANE.position && !!fin && isLocked(draft, FIN.position.id));

  const editor = edit ? (
    <form
      className="mt-3 flex flex-wrap items-center justify-center gap-3 text-copy"
      onSubmit={(event) => {
        event.preventDefault();
        if (position === null || locked(edit.field)) return;
        const changes: Record<string, string> = {
          [edit.field.id]: edit.gap ? toText(position, 8) : edit.text.trim(),
        };
        if (linked && tail && fin) {
          changes[FIN.position.id] = toText(
            fin.stations[0].x + position - tail.stations[0].x
          );
        }
        update((current) => ({
          ...current,
          draft: writeChoices(current.draft, changes),
        }));
        setEdit(null);
      }}
    >
      {edit.field === TAILPLANE.position && (
        <select
          aria-label="Measure from"
          className={SELECT}
          value={edit.gap ? "gap" : "position"}
          onChange={(event) => {
            const gap = event.target.value === "gap";
            setEdit({
              ...edit,
              gap,
              text:
                position === null ? "" : toText(position - (gap ? root : 0), 8),
            });
          }}
        >
          <option value="position">From wing leading edge</option>
          <option value="gap">From wing trailing edge</option>
        </select>
      )}
      <label>
        {edit.gap ? "Clear gap" : edit.field.label} [m]{" "}
        <input
          key={edit.field.id}
          ref={(node) => {
            if (node && document.activeElement !== node) node.select();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setEdit(null);
          }}
          aria-label={edit.gap ? "Clear gap" : "Edit " + edit.field.label}
          inputMode="decimal"
          className="w-24 border-b border-dashed border-ink bg-transparent p-1 font-medium text-ink outline-none"
          value={edit.text}
          onChange={(event) => setEdit({ ...edit, text: event.target.value })}
        />
      </label>
      <button
        className="rounded-md bg-ink px-3 py-1.5 font-medium text-white disabled:opacity-50"
        disabled={reading?.status !== "ok" || locked(edit.field)}
      >
        Apply
      </button>
      <button type="button" onClick={() => setEdit(null)}>
        Cancel
      </button>
      {reading && reading.status !== "ok" ? (
        <span role="alert">{reading.message}</span>
      ) : null}
      {linked ? (
        <span className="w-full text-center text-ink-muted">
          {edit.gap
            ? "The gap starts behind the wing root. Negative values mean overlap."
            : "Measured between root leading edges."}{" "}
          The fin moves with the tailplane. Body length stays separate.
        </span>
      ) : null}
    </form>
  ) : (
    <p className="m-0 mt-3 text-center text-copy text-ink-muted">
      Click a dimension to type a value or drag its line.
    </p>
  );

  function dimension(
    field: NumberField,
    value: number,
    from: number,
    to: number,
    at: number,
    anchor: number,
    scale: number,
    horizontal = false
  ) {
    const disabled = locked(field);
    const gap = gapMode && field === TAILPLANE.position;
    const tailLabel = gap ? "Clear gap" : "Wing to tail";
    const label = field === TAILPLANE.position ? tailLabel : field.label;
    const cursor = horizontal ? "ew-resize" : "ns-resize";
    const active = edit?.field === field;
    const begin = () => {
      if (!disabled) setEdit({ field, gap, text: toText(value, 8) });
    };
    // In the local drawing frame, x follows the dimension and y runs
    // from the dimension line back to the measured part.
    const reach = anchor - at;
    const highlighted =
      "group-hover:opacity-100 group-focus-visible:opacity-100";
    const middle = Math.max(
      95,
      Math.min(horizontal ? 805 : 405, (from + to) / 2)
    );
    return (
      <g
        role="button"
        aria-label={field.label + " dimension"}
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
        transform={
          horizontal ? `translate(0 ${at})` : `translate(${at} 0) rotate(-90)`
        }
        className={
          "group " +
          (disabled
            ? "text-ink-muted"
            : "touch-none select-none text-ink-muted hover:text-ink")
        }
        style={{ cursor: disabled ? "not-allowed" : cursor }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            begin();
          }
        }}
        onClick={() => {
          if (!active) begin();
        }}
        onPointerDown={(event) => {
          if (disabled || event.button !== 0) return;
          const matrix = event.currentTarget.ownerSVGElement?.getScreenCTM?.();
          if (!matrix) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = {
            start: horizontal ? event.clientX : event.clientY,
            factor: (horizontal ? 2 : 1) / (scale * matrix.a),
          };
          begin();
        }}
        onPointerMove={(event) => {
          if (
            !drag.current ||
            !event.currentTarget.hasPointerCapture(event.pointerId)
          )
            return;
          const delta =
            (horizontal ? event.clientX : event.clientY) - drag.current.start;
          if (Math.abs(delta) >= 2)
            setEdit({
              field,
              gap,
              text: toText(value + delta * drag.current.factor, 3),
            });
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
          setEdit(null);
        }}
      >
        <g transform={horizontal ? undefined : "scale(-1 1)"}>
          <g pointerEvents="none" stroke="currentColor" fill="none">
            <path
              d={`M${from} 0V${reach}M${to} 0V${reach}`}
              strokeDasharray="4 4"
              opacity={active ? 0.95 : 0.38}
              className={highlighted}
            />
            <g opacity={active ? 1 : 0} className={highlighted}>
              <path
                d={`M${from} ${reach}H${to}`}
                strokeWidth="3"
                strokeDasharray={horizontal ? "6 4" : undefined}
              />
              <circle
                cx={from}
                cy={reach}
                r="4"
                fill="#fbfaf6"
                strokeWidth="2"
              />
              <circle cx={to} cy={reach} r="4" fill="#fbfaf6" strokeWidth="2" />
            </g>
          </g>
          <path
            d={`M${from} 0H${to}M${from} -7v14M${to} -7v14`}
            stroke="currentColor"
            strokeWidth={active ? 2.5 : 1.5}
          />
          <path d={`M${from} 0H${to}`} stroke="transparent" strokeWidth="32" />
        </g>
        <text
          x={horizontal ? middle : -middle}
          y="-7"
          fontSize="16"
          textAnchor="middle"
          fill="currentColor"
          stroke="#f1f0ec"
          strokeWidth="5"
          paintOrder="stroke"
        >
          {label}{" "}
          {active && reading?.status === "ok"
            ? toText(reading.value)
            : toText(value)}{" "}
          m{disabled ? " · Locked" : ""}
        </text>
      </g>
    );
  }
  return { dimension, editor, gapMode };
}
