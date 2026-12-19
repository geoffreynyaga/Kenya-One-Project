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
      className="mt-3 flex flex-wrap items-center justify-center gap-3 text-body"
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
          className="bg-field p-1"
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
          className="w-24 border-b border-dashed border-ink bg-field p-1 font-mono"
          value={edit.text}
          onChange={(event) => setEdit({ ...edit, text: event.target.value })}
        />
      </label>
      <button
        className="bg-ink px-3 py-1 text-panel disabled:opacity-50"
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
    <p className="m-0 mt-3 text-center text-body text-ink-muted">
      Click a dimension to type a value or drag its line.
    </p>
  );

  function dimension(
    field: NumberField,
    value: number,
    from: number,
    to: number,
    at: number,
    horizontal = false
  ) {
    const disabled = locked(field);
    const label = field === TAILPLANE.position ? "Wing to tail" : field.label;
    const cursor = horizontal ? "ew-resize" : "ns-resize";
    const active = edit?.field === field;
    const begin = () => {
      if (!disabled) setEdit({ field, text: String(value) });
    };
    const distance = to - from;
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
          disabled
            ? "text-ink-muted"
            : "touch-none select-none text-accent-dark hover:text-ink"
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
            factor:
              ((distance ? value / distance : 0) * (horizontal ? 2 : 1)) /
              matrix.a,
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
          stroke="#fbfaf6"
          strokeWidth="5"
          paintOrder="stroke"
        >
          {label}{" "}
          {active && position !== null ? toText(position) : toText(value)} m
          {disabled ? " · Locked" : ""}
        </text>
      </g>
    );
  }
  return { dimension, editor };
}
