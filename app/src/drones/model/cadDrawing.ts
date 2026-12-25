import type { CadAssembly } from "./cad";
import type { Geometry } from "./designFields";
import { toText } from "./fields";
import { bodyLoop } from "./geometry";
import { outlinesOf, type Point } from "./mesh";

/** Plan projection with unscaled annotations. All labelled values are mm. */
export function cadDrawing(
  geometry: Geometry,
  { bodies, components }: CadAssembly
) {
  const { body, wing } = geometry;
  if (!wing) throw Error("Complete the wing before exporting.");
  const outlines = outlinesOf(geometry);
  const points = outlines.flat();
  const tip = wing.stations[wing.stations.length - 1];
  const nose = Math.min(...points.map((p) => p[0]), body?.noseX ?? 0);
  const aft = Math.max(
    ...points.map((p) => p[0]),
    body ? body.noseX + body.length : 0
  );
  const length = (aft - nose) * 1000;
  let lo = nose * 1000;
  let hi = aft * 1000;
  let half =
    1000 *
    Math.max(...points.map((p) => Math.abs(p[1])), (body?.width ?? 0) / 2);
  for (const {
    centreMm: c,
    sizeMm: s,
    propDiameterMm: d,
    kind,
    omitted,
  } of components) {
    if (omitted || !c || !s) continue;
    const reach = Math.max(s[0], kind === "lift" ? (d ?? 0) : 0) / 2;
    lo = Math.min(lo, c[0] - reach);
    hi = Math.max(hi, c[0] + reach);
    half = Math.max(half, Math.abs(c[1]) + Math.max(s[1], d ?? 0) / 2);
  }
  const scale = Math.min(440 / half, 525 / (hi - lo));
  const y = (aftMm: number) => 415 + (aftMm - (lo + hi) / 2) * scale;
  const x = (rightMm: number) => 500 + rightMm * scale;
  const xy = ([aft, right]: Point) =>
    toText(x(right * 1000), 3) + "," + toText(y(aft * 1000), 3);
  const drawing = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1050 760" width="1050" height="760">',
    '<rect width="1050" height="760" fill="white"/>',
    '<g fill="#152f3b" font-family="sans-serif" font-size="16">',
    '<text x="30" y="33" font-size="22" font-weight="bold">DRAFT · Drone plan</text>',
    '<text x="1020" y="33" text-anchor="end">Millimetres · Do not scale from this drawing</text>',
    '<path stroke="#647687" stroke-dasharray="7 6" d="M500 135V697"/>',
    '<g fill="#deebef" stroke="#152f3b" stroke-width="1.5">',
    ...outlines.map((loop) => `<polygon points="${loop.map(xy).join(" ")}"/>`),
  ];
  if (body)
    drawing.push(
      `<polygon points="${bodyLoop(body)
        .map(([aft, right]) => xy([aft, right, 0]))
        .join(" ")}"/>`
    );
  drawing.push("</g>");
  for (const { origin, tube } of bodies) {
    if (!tube) continue;
    const [front, rear] = [-0.5, 0.5].map((at) =>
      origin.map((n, i) => n + at * tube.along[i])
    );
    drawing.push(
      `<path data-tube="" stroke="#152f3b" stroke-width="${tube.outerMm * scale}" d="M${x(front[1])} ${y(front[0])}L${x(rear[1])} ${y(rear[0])}"/>`
    );
  }
  for (const {
    centreMm: c,
    sizeMm: s,
    propDiameterMm: d,
    pusher,
    kind,
    omitted,
  } of components) {
    if (omitted || !c || !s) continue;
    const front = y(c[0] - s[0] / 2);
    drawing.push(
      `<rect x="${x(c[1] - s[1] / 2)}" y="${front}" width="${s[1] * scale}" height="${s[0] * scale}" fill="#73d3bd" stroke="#00695c"/>`
    );
    if (d && kind === "lift")
      drawing.push(
        `<circle cx="${x(c[1])}" cy="${y(c[0])}" r="${(d / 2) * scale}" fill="none" stroke="#c34f16" stroke-width="3"/>`
      );
    else if (d)
      drawing.push(
        `<path stroke="#c34f16" stroke-width="3" d="M${x(c[1] - d / 2)} ${pusher ? y(c[0] + s[0] / 2) : front}h${d * scale}"/>`
      );
  }
  const left = x(-tip.y * 1000),
    right = x(tip.y * 1000),
    front = y(nose * 1000),
    rear = y(aft * 1000);
  drawing.push(
    '<g fill="none" stroke="#435565">',
    `<path d="M${left} 90H${right} M${left} 82V${y(tip.x * 1000)} M${right} 82V${y(tip.x * 1000)}"/>`,
    `<path d="M975 ${front}V${rear} M958 ${front}H985 M958 ${rear}H985"/>`,
    "</g>",
    `<text x="500" y="79" text-anchor="middle">Wing span ${toText(2000 * tip.y, 2)}</text>`,
    `<text transform="translate(1005 ${(front + rear) / 2}) rotate(-90)" text-anchor="middle">Airframe length ${toText(length, 2)}</text>`,
    '<text x="30" y="715">Green boxes show confirmed equipment. Orange lines show known propeller diameters. Dark lines show spars and booms.</text>',
    '<text x="30" y="741">See the JSON manifest for missing parts and checks. This drawing is for layout only.</text>',
    "</g></svg>"
  );
  return drawing.join("\n");
}
