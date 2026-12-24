import { bodyCutAt, bodyCuts } from "../model/geometry";
import {
  heightsOf,
  sizeOf,
  type SectionSize,
  type ShapedBody,
} from "../model/sectionEdits";
import { DragPart, Grip, useHeldScale } from "./DragPart";
import { niceStep } from "../../components/chart/niceStep";

const WIDTH = 1000;
const LEFT = 40;
const GAP = 58;
const CUTS = 96;

const mm = (metres: number) => Math.round(metres * 1000);

/**
 * The body from the side and from above at one scale, nose on the left. Each
 * cross-section is a line to pick. The chosen one slides along the body.
 */
export function BodyProfile({
  body,
  rootChord,
  index,
  onIndex,
  onChange,
}: {
  body: ShapedBody;
  rootChord: number;
  index: number;
  onIndex: (index: number) => void;
  onChange: (change: Partial<SectionSize>) => void;
}) {
  const [low, high] = heightsOf(body);
  // A short, tall body would otherwise fill the window.
  const natural = Math.min(
    (WIDTH - 2 * LEFT) / body.length,
    360 / (high - low + body.width)
  );
  const { scale, onHold } = useHeldScale(natural);
  const left = (WIDTH - body.length * scale) / 2;
  const sideAt = GAP + high * scale;
  const aboveAt = sideAt - low * scale + GAP + (body.width / 2) * scale;
  const bottom = aboveAt + (body.width / 2) * scale + 40;
  const along = (metres: number) => left + metres * scale;

  const cuts = bodyCuts(body, CUTS).map((at) => ({
    at,
    ...bodyCutAt(body, at),
  }));
  const loop = (
    upper: (cut: (typeof cuts)[number]) => number,
    lower: typeof upper
  ) =>
    `M${[
      ...cuts.map((cut) => `${along(cut.at)} ${upper(cut)}`),
      ...cuts.map((cut) => `${along(cut.at)} ${lower(cut)}`).reverse(),
    ].join("L")}Z`;

  const sizes = body.sections.map((section) => sizeOf(body, section));
  const last = sizes.length - 1;
  const lineOf = ({ along: at, width, height, centre }: SectionSize) =>
    `M${along(at)} ${sideAt - (centre + height / 2) * scale}V${
      sideAt - (centre - height / 2) * scale
    }M${along(at)} ${aboveAt - (width / 2) * scale}V${
      aboveAt + (width / 2) * scale
    }`;
  const picked = sizes[index];
  const step = niceStep(mm(body.length) / 400);

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${bottom}`}
      role="group"
      aria-label="Body from the side and from above"
      className="block w-full select-none"
      fontSize="13"
    >
      <text x={LEFT} y="20" fontWeight="600" fill="#14171a">
        Side
      </text>
      <text
        x={LEFT}
        y={aboveAt - (body.width / 2) * scale - 14}
        fontWeight="600"
        fill="#14171a"
      >
        From above
      </text>
      <g fill="#fff" stroke="#14171a" strokeWidth="1.6">
        <path
          d={loop(
            ({ centre, height }) => sideAt - (centre + height / 2) * scale,
            ({ centre, height }) => sideAt - (centre - height / 2) * scale
          )}
        />
        <path
          d={loop(
            ({ width }) => aboveAt - (width / 2) * scale,
            ({ width }) => aboveAt + (width / 2) * scale
          )}
        />
      </g>
      <path
        d={`M${along(-body.noseX)} ${sideAt}H${along(rootChord - body.noseX)}`}
        stroke="#5a6068"
        strokeWidth="4"
      />
      <text
        x={along(rootChord / 2 - body.noseX)}
        y={sideAt - 8}
        textAnchor="middle"
        fill="#5a6068"
      >
        Wing root
      </text>
      {sizes.map((size, at) =>
        at === index ? null : (
          <g
            key={body.sections[at].at}
            role="button"
            tabIndex={0}
            aria-label={`Pick cross-section ${at + 1}`}
            className="cursor-pointer text-ink-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
            onClick={() => onIndex(at)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              onIndex(at);
            }}
          >
            <path d={lineOf(size)} stroke="currentColor" />
            <path
              d={`M${along(size.along)} ${GAP - 20}V${bottom - 20}`}
              stroke="transparent"
              strokeWidth="14"
            />
            <text
              x={along(size.along)}
              y={bottom - 8}
              textAnchor="middle"
              fill="currentColor"
            >
              {at + 1}
            </text>
          </g>
        )
      )}
      <path d={lineOf(picked)} stroke="#14171a" strokeWidth="3" />
      <text
        x={along(picked.along)}
        y={bottom - 8}
        textAnchor="middle"
        fontWeight="700"
        fill="#14171a"
      >
        {index + 1}
      </text>
      {index > 0 && index < last ? (
        <DragPart
          label="Distance of the cross-section from the nose"
          text={`${mm(picked.along)} mm`}
          value={mm(picked.along)}
          min={mm(sizes[index - 1].along) + 1}
          max={mm(sizes[index + 1].along) - 1}
          step={step}
          valueAt={({ x }) => (1000 * (x - left)) / scale}
          onChange={(value) => onChange({ along: value / 1000 })}
          onHold={onHold}
        >
          <Grip x={along(picked.along)} y={sideAt - picked.centre * scale} />
        </DragPart>
      ) : null}
    </svg>
  );
}
