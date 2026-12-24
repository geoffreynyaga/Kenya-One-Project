import { useId, useState, useSyncExternalStore } from "react";
import { toText, type NumberField } from "../model/fields";
import { NAIROBI, type Place } from "../model/mapOrigin";
import { OUTBOUND_KM, RETURN_KM } from "../model/rangeFields";
import { DragPart, useHeldScale } from "./DragPart";
import { niceStep } from "../../components/chart/niceStep";
import { ViewBar, ViewChoice, ViewToggles } from "./ViewBar";

const W = 900,
  H = 450,
  X = 130,
  Y = 222;
const WIDTH = 665;
// The origin is a visual reference only. East-west distance at the reference
// latitude, in the Web Mercator projection used for standard OSM tiles.
// https://wiki.openstreetmap.org/wiki/Slippy_map_tilenames
export function mapTiles(
  reach: number,
  origin: Place = NAIROBI,
  /** How far the map runs past the drawing on each side, in its units. */
  past = { x: 0, y: 0 }
) {
  const lat = (origin.latitude * Math.PI) / 180;
  const { longitude } = origin;
  const world = (2 * Math.PI * 6378.137 * Math.cos(lat) * WIDTH) / reach;
  const zoom = Math.floor(Math.log2(world / 256));
  if (zoom < 2 || zoom > 19) return [];
  const count = 2 ** zoom;
  const tile = world / count;
  const left = X - (world * (longitude + 180)) / 360;
  const top = Y - (world * (1 - Math.asinh(Math.tan(lat)) / Math.PI)) / 2;
  const tiles: { x: number; y: number; size: number; url: string }[] = [];
  const start = Math.floor((-past.x - left) / tile);
  for (let i = start; i < (W + past.x - left) / tile; i++) {
    const firstRow = Math.floor((-past.y - top) / tile);
    for (let j = firstRow; j < (H + past.y - top) / tile; j++) {
      if (j < 0 || j >= count) continue;
      tiles.push({
        x: left + i * tile,
        y: top + j * tile,
        size: tile,
        url: `https://tile.openstreetmap.org/${zoom}/${((i % count) + count) % count}/${j}.png`,
      });
    }
  }
  return tiles;
}

const subscribe = (onChange: () => void) => {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
};

/** How much of the window lies outside the drawing, in the drawing's units. */
function useSurround() {
  const width = useSyncExternalStore(subscribe, () => window.innerWidth);
  const height = useSyncExternalStore(subscribe, () => window.innerHeight);
  // The panels beside the drawing. See the frame's classes below.
  const beside = width < 1024 ? 24 : 584;
  const unit = W / (width - beside);
  return {
    x: beside * unit,
    y: Math.max(0, (height * unit - H) / 2),
  };
}

function Backdrop() {
  const id = useId();
  return (
    <>
      <defs>
        <pattern id={id} width="52" height="52" patternUnits="userSpaceOnUse">
          <path d="M0 52V0H52" stroke="#a3b4ad" strokeWidth=".8" fill="none" />
        </pattern>
      </defs>
      <rect x={-2 * W} y={-4 * H} width={5 * W} height={9 * H} fill="#eaf0e8" />
      <g stroke="#bbd3bc" fill="none">
        {Array.from({ length: 10 }, (_, i) => (
          <path
            key={i}
            transform={`translate(${i * 14} ${i * 13})`}
            d="M-160 375C180 480 35 145 245 128S360 -40 435 -170M422 475C560 424 510 284 670 295S780 81 965 65"
          />
        ))}
      </g>
      <rect x={-2 * W} y={-4 * H} width={5 * W} height={9 * H} fill={`url(#${id})`} />
    </>
  );
}

export function RangeFigure({
  origin,
  outboundKm,
  returnKm,
  returns,
  onDistance,
}: {
  origin: Place;
  outboundKm: number;
  returnKm: number | null;
  returns: boolean;
  onDistance: (field: NumberField, km: number) => void;
}) {
  const [back, setBack] = useState(false);
  const [map, showMap] = useState(true);
  const [failed, setFailed] = useState(false);
  const returning = returns && back && returnKm !== null;
  const km = returning ? returnKm : outboundKm;
  const { scale, onHold } = useHeldScale((km * 4) / 3);
  const x = X + (WIDTH * km) / scale;
  const tick = niceStep(scale / 5);
  const tiles = mapTiles(scale, origin, useSurround());
  const online = map && !failed && tiles.length > 0;
  const label = returning ? "Return" : "Outbound";
  const mid = (x + X) / 2;
  return (
    <div className="absolute inset-0 overflow-hidden bg-studio-canvas">
      <ViewBar>
        <ViewChoice
          label="Leg"
          value={returning ? "return" : "outbound"}
          onChange={(leg) => setBack(leg === "return")}
          options={[
            { id: "outbound", label: `Outbound · ${toText(outboundKm)} km` },
            ...(returns
              ? [
                  {
                    id: "return" as const,
                    disabled: returnKm === null,
                    label:
                      returnKm === null
                        ? "Return distance not entered"
                        : `Return · ${toText(returnKm)} km`,
                  },
                ]
              : []),
          ]}
        />
        <ViewToggles
          label="Shown on the drawing"
          options={[{ id: "map", label: "Map", on: online }]}
          onChange={(_, on) => {
            showMap(on);
            setFailed(false);
          }}
        />
      </ViewBar>
      <div className="absolute left-3 right-3 top-1/2 -translate-y-1/2 lg:left-[244px] lg:right-[340px]">
        {online &&
          tiles.map((t) => (
            <img
              key={`${t.x},${t.y}`}
              alt=""
              draggable={false}
              referrerPolicy="origin"
              className="pointer-events-none absolute max-w-none opacity-70 saturate-50"
              src={t.url}
              style={{
                left: (t.x / W) * 100 + "%",
                top: (t.y / H) * 100 + "%",
                width: ((t.size + 0.5) / W) * 100 + "%",
                height: ((t.size + 0.5) / H) * 100 + "%",
              }}
              onError={() => setFailed(true)}
            />
          ))}
        <svg
          viewBox="0 0 900 450"
          className="relative block w-full select-none overflow-visible"
          role="group"
          aria-label={label + " distance reference"}
          fill="#14171a"
          fontSize="19"
        >
          {!online && <Backdrop />}
          <g transform={`translate(${X} ${Y})`} stroke="#28596b" fill="none">
            {[0.25, 0.5, 0.75, 1].map((share) => (
              <circle
                key={share}
                r={WIDTH * share}
                strokeDasharray="5 6"
                strokeOpacity=".36"
                strokeWidth="1.5"
              />
            ))}
          </g>
          <path d={`M${X} ${Y}H${x}`} stroke="white" strokeWidth="10" />
          <path d={`M${X} ${Y}H${x}`} stroke="#14171a" strokeWidth="4" />
          <g
            transform={`translate(${mid} ${Y}) rotate(${returning ? 180 : 0})`}
          >
            <path
              d="M26 0Q24 -4 12 -4H6L-3 -25H-9L-6 -4L-17 -3L-21 -11H-25L-23 0L-25 11H-21L-17 3L-6 4L-9 25H-3L6 4H12Q24 4 26 0Z"
              fill="#14171a"
              stroke="#fff"
              strokeWidth="2"
            />
          </g>
          <g textAnchor="middle" fontWeight="600">
            <rect
              x={mid - 92}
              y={Y - 95}
              width="184"
              height="48"
              rx="8"
              fill="#14171a"
            />
            <text x={mid} y={Y - 63} fontSize="24" fill="white">
              {toText(km)} km
            </text>
            <circle cx={X} cy={Y} r="12" stroke="white" strokeWidth="4" />
            <text
              x={X}
              y={Y + 43}
              stroke="white"
              strokeWidth="6"
              paintOrder="stroke"
            >
              {origin.name.length > 19
                ? origin.name.slice(0, 18) + "…"
                : origin.name}
            </text>
            <DragPart
              key={label}
              label={label + " distance on the drawing"}
              text={toText(km) + " km"}
              value={km}
              max={scale}
              valueAt={(p) => ((p.x - X) * scale) / WIDTH}
              onChange={(v) =>
                onDistance(returning ? RETURN_KM : OUTBOUND_KM, v)
              }
              onHold={onHold}
            >
              <g transform={`translate(${x} ${Y})`}>
                <circle r="35" fill="transparent" />
                <path
                  d="M0 0C-5 -8 -21 -23 -21 -36A21 21 0 0 1 21 -36C21 -23 5 -8 0 0Z"
                  stroke="white"
                  strokeWidth="3"
                  fill="#14171a"
                />
                <circle cy="-36" r="7" fill="#fff" />
                <text y="43" stroke="white" strokeWidth="6" paintOrder="stroke">
                  Site
                </text>
              </g>
            </DragPart>
          </g>
          <g
            transform="translate(36 408)"
            stroke="#fff"
            strokeWidth="5"
            paintOrder="stroke"
          >
            <text y="-13" fontSize="17">
              {toText(tick, 6)} km
            </text>
            <path
              d={`M0 -6V0H${(WIDTH * tick) / scale}v-6`}
              stroke="#14171a"
              fill="none"
              strokeWidth="3"
            />
          </g>
        </svg>
      </div>
      {online && (
        <a
          className="absolute bottom-0 right-0 bg-studio-panel/90 px-2 py-0.5 text-small text-ink underline lg:right-[328px]"
          target="_blank"
          rel="noreferrer"
          href="https://www.openstreetmap.org/copyright"
        >
          © OpenStreetMap contributors
        </a>
      )}
      {map && !online && (
        <p className="studio-panel absolute left-1/2 top-3 m-0 w-max max-w-[90%] -translate-x-1/2 px-3.5 py-2 lg:left-[calc(50%-48px)]">
          Map unavailable at this scale or connection. Showing the distance
          diagram.
        </p>
      )}
    </div>
  );
}
