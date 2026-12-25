import { useState } from "react";
import { CHOICE_OPTION, CHOICE_TRACK } from "../../components/choiceOption";
import { frame, uprightSeating, type CabinGeometry } from "./fuselage";
interface CabinProps {
  scene: CabinGeometry;
  view: { dimensions: boolean };
  onSelect: (id: string) => void;
}

const measure = (n: number) => (n * 100).toFixed(1) + " cm";
export function Cabin({ scene, view, onSelect }: CabinProps) {
  const { body, cabin, people } = scene;
  const [chosen, setRow] = useState(0);
  const rows = Array.from(new Set(people?.map((p) => p.row)));
  const row = rows.includes(chosen) ? chosen : 0;
  const seats = people?.filter((p) => p.row === row) ?? [];
  const station = seats[0]?.at[0];
  const f =
    body && station >= 0 && station <= body.length
      ? frame(body, station / body.length)
      : null;
  const top = Math.max(
    f ? f.y + f.ry : 0,
    cabin ? cabin.floor + cabin.height : 0,
    ...seats.map((p) => p.at[1] + p.height)
  );
  const bottom = Math.min(
    f ? f.y - f.ry : 0,
    cabin?.floor ?? 0,
    ...seats.map((p) => p.at[1] - 0.42 * p.height)
  );
  const span = Math.max(
    f?.rz ?? 0,
    (cabin?.width ?? 0) / 2,
    ...seats.map((p) => Math.abs(p.at[2]) + 0.27 * p.height)
  );
  const scale = Math.min(
    390 / Math.max(top - bottom, 0.01),
    194 / Math.max(span, 0.01)
  );
  const y = (n: number) => 246 + scale * ((top + bottom) / 2 - n);
  const w = cabin ? cabin.width * scale : 0;
  const h = cabin ? cabin.height * scale : 0;
  const floor = y(cabin?.floor ?? 0);
  const base = y(bottom) + 35;
  const left = -(span * scale + 32);
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-2 lg:bottom-[144px] lg:top-[114px]">
      {rows.length > 1 && (
        <div
          className={`flex flex-wrap justify-center gap-0.5 rounded-lg p-1 ${CHOICE_TRACK}`}
        >
          {rows.map((i) => (
            <button
              key={i}
              type="button"
              className={`rounded-md px-3 py-2 ${CHOICE_OPTION}`}
              aria-pressed={row === i}
              onClick={() => setRow(i)}
            >
              Row {i + 1}
            </button>
          ))}
        </div>
      )}
      {!cabin && !seats.length ? (
        <button
          type="button"
          onClick={() => onSelect("cabin")}
          className="studio-panel p-4"
        >
          Enter the clear cabin dimensions
        </button>
      ) : (
        <svg
          role="img"
          aria-label={
            "Cabin row " +
            (row + 1) +
            (cabin
              ? ", inside width " +
                measure(cabin.width) +
                ", height " +
                measure(cabin.height)
              : "")
          }
          className="min-h-0 w-full flex-1"
          viewBox="-290 0 560 540"
        >
          {f && (
            <ellipse
              cx={0}
              cy={y(f.y)}
              rx={f.rz * scale}
              ry={f.ry * scale}
              stroke="#87959e"
              fill="#dce0de"
              strokeWidth={3}
            />
          )}
          {cabin && (
            <g>
              <rect
                x={-w / 2}
                y={floor - h}
                width={w}
                height={h}
                rx={Math.min(w, h) * 0.095}
                fill="#fdfcfa"
                fillOpacity={0.92}
                stroke="#376080"
                strokeWidth={2.5}
              />
              <path
                d={`M${-w / 2 + 10} ${floor}h${w - 20}`}
                stroke="#405464"
                strokeWidth={4}
              />
            </g>
          )}
          {seats.map(({ at, height, pilot, name }) => (
            <g
              key={name}
              transform={`translate(${at[2] * scale} ${y(at[1])}) scale(${(height * scale) / 100})`}
              stroke="#273238"
              strokeWidth={0.65}
              fill={pilot ? "#efb63f" : "#70b3aa"}
            >
              <title>{name}</title>
              <rect
                x="-22"
                y="-76"
                width="44"
                height="76"
                rx="9"
                fill="#64717a"
              />
              <rect x="-24" width="48" height="10" rx="4" fill="#414e56" />
              <rect x="-6" y="-81" width="12" height="18" />
              <circle cy="-87.3" r="12.7" />
              <path d="M-16 -7 L-21 -62 Q-20 -73 0 -73 Q20 -73 21 -62 L16 -7Z" />
              {[-1, 1].map((k) => (
                <g key={k} transform={"scale(" + k + " 1)"}>
                  <path d="M4 -11 L19 -61" stroke="#35444b" strokeWidth={3} />
                  <rect x="16" y="-65" width="10" height="36" rx="5" />
                  <circle cx="19" cy={pilot ? -49 : -29} r="5" />
                  <path d="M4 -9 L18 -9 L16 36 L6 36Z" />
                  <circle cx="11" cy="-9" r="7.2" />
                  <rect
                    x="5.5"
                    y="31"
                    width="11"
                    height="10.6"
                    rx="4"
                    fill="#34434c"
                  />
                </g>
              ))}
            </g>
          ))}
          {view.dimensions && cabin && (
            <g stroke="#285477" fill="none" strokeWidth={1.6}>
              <path
                d={`M${-w / 2} ${floor}V${base + 7} M${w / 2} ${floor}V${base + 7} M${left - 7} ${floor}H${-w / 2} M${left - 7} ${floor - h}H${-w / 2}`}
                opacity={0.6}
              />
              <path
                d={`M${-w / 2} ${base}h${w}m-8 -4l8 4 -8 4 M${-w / 2 + 8} ${base - 4}l-8 4 8 4 M${left} ${floor}v${-h}m-4 8l4 -8 4 8 M${left - 4} ${floor - 8}l4 8 4 -8`}
              />
              <g
                textAnchor="middle"
                fill="#285477"
                fontSize="18"
                fontWeight={600}
                stroke="none"
              >
                <text y={base + 24}>{measure(cabin.width)} inside</text>
                <text
                  transform={`translate(${left - 12} ${floor - h / 2}) rotate(-90)`}
                >
                  {measure(cabin.height)} clear
                </text>
              </g>
            </g>
          )}
        </svg>
      )}
      {seats.length > 0 && (
        <p className="m-0 text-center text-small text-ink-body">
          Row {row + 1} at {station.toFixed(2)} m
          {f ? " · Outer contour in grey" : ""}
        </p>
      )}
      {cabin && (
        <button
          type="button"
          onClick={() => onSelect("cabin")}
          className="rounded-md px-2 py-1 text-small text-ink-body underline underline-offset-4"
        >
          Upright seating guide · {uprightSeating.perSeat} in per seat,{" "}
          {uprightSeating.height} in high
        </button>
      )}
    </div>
  );
}
