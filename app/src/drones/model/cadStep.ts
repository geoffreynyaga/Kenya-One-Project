import type { CadAssembly, CadBody, CadHole, CadTube } from "./cad";
import { dot, normalOf, type Face, type Point } from "./mesh";
import type { Patch } from "./skins";
import { fitSpline } from "./spline";

type Add = (entity: string) => string;
const real = (value: number) => {
  if (!Number.isFinite(value)) throw Error("Check the assembly dimensions.");
  return value.toExponential(11).toUpperCase();
};
const point = (p: Point) => `CARTESIAN_POINT('',(${p.map(real)}))`;
const direction = (v: Point) => {
  const norm = Math.hypot(...v);
  if (!norm) throw Error("The assembly contains a zero-area face.");
  return `DIRECTION('',(${v.map((x) => real(x / norm))}))`;
};
const label = (s: string) =>
  `'${s.replace(/[^ -~]|\\/g, " ").replace(/'/g, "''")}'`;

const notClosed = (name: string) =>
  Error(`Could not form a closed solid for ${name}. Check its dimensions.`);

/**
 * STEP AP214. Neighbouring faces share topological edges, including the
 * centreline of the wing. Weld at sub-micron precision to collapse the many
 * samples at either pole of the body into a single vertex.
 */
function solid(add: Add, body: CadBody) {
  const vertices = new Map<string, string>();
  const edges = new Map<
    string,
    { id: string; start: string; usedTwice: boolean }
  >();
  const cartesian = new Map<string, string>();
  const vertex = (p: Point) => {
    const key = p.join();
    const found = vertices.get(key);
    if (found) return found;
    const position = add(point(p));
    const id = add(`VERTEX_POINT('',${position})`);
    vertices.set(key, id);
    cartesian.set(id, position);
    return id;
  };
  const face = (loop: Face) => {
    const ids = loop.map(vertex);
    let x = "";
    const bounds = loop.map((a, i) => {
      const j = (i + 1) % loop.length;
      const start = ids[i];
      const end = ids[j];
      const key = [start, end].sort().join();
      const v = loop[j].map((n, k) => n - a[k]) as Point;
      if (i === 0) x = add(direction(v));
      let edge = edges.get(key);
      if (edge) {
        if (edge.start === start || edge.usedTwice) throw notClosed(body.name);
        edge.usedTwice = true;
      } else {
        const vector = add(`VECTOR('',${i === 0 ? x : add(direction(v))},1.)`);
        const line = add(`LINE('',${cartesian.get(start)},${vector})`);
        const id = add(`EDGE_CURVE('',${start},${end},${line},.T.)`);
        edge = { id, start, usedTwice: false };
        edges.set(key, edge);
      }
      return add(
        `ORIENTED_EDGE('',*,*,${edge.id},${edge.start === start ? ".T." : ".F."})`
      );
    });
    const border = add(`EDGE_LOOP('',(${bounds}))`);
    const bound = add(`FACE_OUTER_BOUND('',${border},.T.)`);
    const z = add(direction(normalOf(loop)));
    const axes = add(
      `AXIS2_PLACEMENT_3D('',${cartesian.get(ids[0])},${z},${x})`
    );
    const plane = add(`PLANE('',${axes})`);
    return add(`ADVANCED_FACE('',(${bound}),${plane},.T.)`);
  };
  const faces = body.faces.flatMap((raw) => {
    const rounded = raw.map((p) => p.map((v) => Number(v.toFixed(8))) as Point);
    const loop = rounded.filter(
      (p, i) => p.join() !== rounded[(i + 1) % rounded.length].join()
    );
    // A face welded down to a line leaves its neighbours sharing that line.
    return loop.length < 3 ? [] : [face(loop)];
  });
  if ([...edges.values()].some((e) => !e.usedTwice)) throw notClosed(body.name);
  const shell = add(`CLOSED_SHELL('',(${faces}))`);
  return add(`MANIFOLD_SOLID_BREP(${label(body.name)},${shell})`);
}

/** A tube with true round surfaces, so CAD reads its diameters exactly. */
function tubeSolid(add: Add, name: string, tube: CadTube) {
  const { along, outerMm, innerMm } = tube;
  const length = Math.hypot(...along);
  const axis = along.map((n) => n / length) as Point;
  const side = normalOf([[0, 0, 0], axis, axis[2] ? [0, 1, 0] : [0, 0, 1]]);
  const out = Math.hypot(...side);
  const z = add(direction(axis));
  const x = add(direction(side));
  const ends = [-0.5, 0.5].map((at) => along.map((n) => n * at) as Point);
  const frames = ends.map((end) =>
    add(`AXIS2_PLACEMENT_3D('',${add(point(end))},${z},${x})`)
  );
  const edgeUse = (edge: string, forward: boolean) =>
    add(`ORIENTED_EDGE('',*,*,${edge},.${forward ? "T" : "F"}.)`);
  const wall = (radius: number, sense: "T" | "F") => {
    const seam = ends.map((end) =>
      add(point(end.map((n, i) => n + (radius * side[i]) / out) as Point))
    );
    const corners = seam.map((p) => add(`VERTEX_POINT('',${p})`));
    const line = add(`LINE('',${seam[0]},${add(`VECTOR('',${z},1.)`)})`);
    const joint = add(`EDGE_CURVE('',${corners[0]},${corners[1]},${line},.T.)`);
    const rims = corners.map((corner, i) => {
      const circle = add(`CIRCLE('',${frames[i]},${real(radius)})`);
      return add(`EDGE_CURVE('',${corner},${corner},${circle},.T.)`);
    });
    const outside = sense === "T";
    const loop = [
      edgeUse(rims[0], outside),
      edgeUse(joint, true),
      edgeUse(rims[1], !outside),
      edgeUse(joint, false),
    ];
    const surface = add(`CYLINDRICAL_SURFACE('',${frames[0]},${real(radius)})`);
    const bound = add(
      `FACE_OUTER_BOUND('',${add(`EDGE_LOOP('',(${loop}))`)},.T.)`
    );
    return {
      rims,
      face: add(`ADVANCED_FACE('',(${bound}),${surface},.${sense}.)`),
    };
  };
  const walls = [wall(outerMm / 2, "T")];
  if (innerMm > 0) walls.push(wall(innerMm / 2, "F"));
  const caps = frames.map((frame, end) => {
    const bounds = walls.map(({ rims }, i) => {
      const loop = add(
        `EDGE_LOOP('',(${edgeUse(rims[end], (end === 1) === (i === 0))}))`
      );
      return add(`FACE_${i === 0 ? "OUTER_" : ""}BOUND('',${loop},.T.)`);
    });
    return add(
      `ADVANCED_FACE('',(${bounds}),${add(`PLANE('',${frame})`)},.${end === 1 ? "T" : "F"}.)`
    );
  });
  const shell = add(
    `CLOSED_SHELL('',(${[...walls.map(({ face }) => face), ...caps]}))`
  );
  return add(`MANIFOLD_SOLID_BREP(${label(name)},${shell})`);
}

/** Knots without repeats, then how often each one repeats. */
function knotLists(knots: number[]) {
  const values = [...new Set(knots)];
  const counts = values.map((value) => knots.filter((k) => k === value).length);
  return { values: values.map(real), counts };
}

/**
 * Smooth surfaces sewn along the edges they share. Edges left over lie in
 * planes across the open ends and are closed with flat faces. When `hole` is
 * present, cuts a cylindrical through-hole between the two flat end caps.
 */
function skinSolid(
  add: Add,
  name: string,
  patches: Patch[],
  hole?: CadHole
) {
  const spot = (p: Point) => p.map((n) => Math.round(n * 1e6)).join();
  const vertices = new Map<string, { vertex: string; position: string }>();
  const vertexAt = (p: Point) => {
    const key = spot(p);
    const found = vertices.get(key);
    if (found) return found;
    const position = add(point(p));
    const made = { position, vertex: add(`VERTEX_POINT('',${position})`) };
    vertices.set(key, made);
    return made;
  };
  interface Edge {
    id: string;
    row: Point[];
    uses: boolean[];
  }
  const edges = new Map<string, Edge>();
  /** The edge along `row`, or null when the row closes to a point. */
  const edgeAlong = (row: Point[], at: number[]) => {
    const ends = [row[0], row[row.length - 1]];
    const middle = [0, 1, 2].map(
      (axis) => row.reduce((sum, p) => sum + p[axis], 0) / row.length
    ) as Point;
    if (spot(ends[0]) === spot(ends[1]) && spot(middle) === spot(ends[0]))
      return null;
    const key = [...ends.map(spot).sort(), spot(middle)].join("|");
    let edge = edges.get(key);
    const forward = !edge || spot(edge.row[0]) === spot(ends[0]);
    if (!edge) {
      const [from, to] = ends.map(vertexAt);
      let curve: string;
      if (row.length === 2) {
        const way = add(
          direction(row[1].map((n, i) => n - row[0][i]) as Point)
        );
        curve = add(`LINE('',${from.position},${add(`VECTOR('',${way},1.)`)})`);
      } else {
        const { degree, knots, through } = fitSpline(at);
        const { values, counts } = knotLists(knots);
        const poles = through(row).map((p) => add(point(p)));
        curve = add(
          `B_SPLINE_CURVE_WITH_KNOTS('',${degree},(${poles}),.UNSPECIFIED.,.F.,.F.,(${counts}),(${values}),.UNSPECIFIED.)`
        );
      }
      const id = add(`EDGE_CURVE('',${from.vertex},${to.vertex},${curve},.T.)`);
      edge = { id, row, uses: [] };
      edges.set(key, edge);
    }
    if (edge.uses.includes(forward)) throw notClosed(name);
    edge.uses.push(forward);
    return add(`ORIENTED_EDGE('',*,*,${edge.id},.${forward ? "T" : "F"}.)`);
  };
  const face = (
    uses: (string | null)[],
    surface: string,
    innerBounds: string[] = []
  ) => {
    const loop = add(`EDGE_LOOP('',(${uses.filter((use) => use !== null)}))`);
    const outer = add(`FACE_OUTER_BOUND('',${loop},.T.)`);
    return add(
      `ADVANCED_FACE('',(${[outer, ...innerBounds]}),${surface},.T.)`
    );
  };
  const sides = patches.map(({ points, rows, columns }) => {
    const [u, v] = [rows, columns].map(fitSpline);
    const partly = points.map(v.through);
    const poles = partly[0]
      .map((_, j) => u.through(partly.map((row) => row[j])))
      .map((column) => column.map((p) => add(point(p))));
    const grid = rows.map((_, i) => `(${poles.map((column) => column[i])})`);
    const [alongU, alongV] = [u, v].map(({ knots }) => knotLists(knots));
    const surface = add(
      `B_SPLINE_SURFACE_WITH_KNOTS('',${u.degree},${v.degree},(${grid}),.UNSPECIFIED.,.F.,.F.,.F.,(${alongU.counts}),(${alongV.counts}),(${alongU.values}),(${alongV.values}),.UNSPECIFIED.)`
    );
    const last = columns.length - 1;
    const back = (at: number[]) => at.map((t) => 1 - t).reverse();
    return face(
      [
        edgeAlong(
          points.map((row) => row[0]),
          rows
        ),
        edgeAlong(points[points.length - 1], columns),
        edgeAlong(points.map((row) => row[last]).reverse(), back(rows)),
        edgeAlong([...points[0]].reverse(), back(columns)),
      ],
      surface
    );
  });
  const open = [...edges.values()]
    .filter(({ uses }) => uses.length === 1)
    .map(({ row, uses }) => (uses[0] ? [...row].reverse() : row));
  interface CapSpec {
    origin: Point;
    normal: Point;
    plane: string;
    uses: (string | null)[];
  }
  const capSpecs: CapSpec[] = [];
  while (open.length) {
    const loop = [open.pop()!];
    for (;;) {
      const end = loop[loop.length - 1];
      const from = spot(end[end.length - 1]);
      if (from === spot(loop[0][0])) break;
      const next = open.findIndex((row) => spot(row[0]) === from);
      if (next < 0) throw notClosed(name);
      loop.push(...open.splice(next, 1));
    }
    const outline = loop.flatMap((row) => row.slice(1));
    const rawNormal = normalOf(outline);
    const norm = Math.hypot(...rawNormal);
    const normal = rawNormal.map((n) => n / norm) as Point;
    const z = add(direction(normal));
    const across = loop[0][loop[0].length - 1].map((n, i) => n - loop[0][0][i]);
    const x = add(direction(across as Point));
    const at = vertexAt(loop[0][0]).position;
    const plane = add(
      `PLANE('',${add(`AXIS2_PLACEMENT_3D('',${at},${z},${x})`)})`
    );
    capSpecs.push({
      origin: loop[0][0],
      normal,
      plane,
      uses: loop.map((row) => edgeAlong(row, [])),
    });
  }
  const boreFaces: string[] = [];
  const capInner = capSpecs.map((): string[] => []);
  if (hole && capSpecs.length === 2) {
    const entryIndex = dot(capSpecs[0].normal, hole.axis) < 0 ? 0 : 1;
    const exitIndex = 1 - entryIndex;
    const ordered = [capSpecs[entryIndex], capSpecs[exitIndex]];
    const k = ordered[1].normal;
    const cosTilt = dot(hole.axis, k);
    if (cosTilt <= 1e-6) throw notClosed(name);
    const proj = hole.axis.map((n, i) => n - cosTilt * k[i]) as Point;
    const projLen = Math.hypot(...proj);
    const isEllipse = projLen > 1e-9;
    let u: Point;
    if (isEllipse) {
      u = proj.map((n) => n / projLen) as Point;
    } else {
      const ref: Point = Math.abs(k[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1];
      const ortho = normalOf([[0, 0, 0], k, ref]);
      const orthoLen = Math.hypot(...ortho);
      u = ortho.map((n) => n / orthoLen) as Point;
    }
    const radius = hole.radiusMm;
    const major = radius / cosTilt;
    const kDir = add(direction(k));
    const uDir = add(direction(u));
    const axisDir = add(direction(hole.axis));
    const edgeUse = (edge: string, forward: boolean) =>
      add(`ORIENTED_EDGE('',*,*,${edge},.${forward ? "T" : "F"}.)`);
    const centers: Point[] = [];
    const seamPoints: Point[] = [];
    const seamPositions: string[] = [];
    const seamVertices: string[] = [];
    const rims: string[] = [];
    for (let end = 0; end < 2; end++) {
      const cap = ordered[end];
      const delta = cap.origin.map((n, i) => n - hole.point[i]) as Point;
      const t = dot(delta, k) / cosTilt;
      const center = hole.point.map((n, i) => n + t * hole.axis[i]) as Point;
      const seam = center.map((n, i) => n + major * u[i]) as Point;
      const seamPos = add(point(seam));
      const seamVert = add(`VERTEX_POINT('',${seamPos})`);
      const frame = add(
        `AXIS2_PLACEMENT_3D('',${add(point(center))},${kDir},${uDir})`
      );
      const curve = isEllipse
        ? add(`ELLIPSE('',${frame},${real(major)},${real(radius)})`)
        : add(`CIRCLE('',${frame},${real(radius)})`);
      const rim = add(`EDGE_CURVE('',${seamVert},${seamVert},${curve},.T.)`);
      centers.push(center);
      seamPoints.push(seam);
      seamPositions.push(seamPos);
      seamVertices.push(seamVert);
      rims.push(rim);
      const capIdx = end === 0 ? entryIndex : exitIndex;
      const innerLoop = add(
        `EDGE_LOOP('',(${edgeUse(rim, end === 0)}))`
      );
      capInner[capIdx].push(add(`FACE_BOUND('',${innerLoop},.T.)`));
    }
    const line = add(
      `LINE('',${seamPositions[0]},${add(`VECTOR('',${axisDir},1.)`)})`
    );
    const joint = add(
      `EDGE_CURVE('',${seamVertices[0]},${seamVertices[1]},${line},.T.)`
    );
    const radialRaw = seamPoints[0].map((n, i) => n - centers[0][i]) as Point;
    const alongAxis = dot(radialRaw, hole.axis);
    const radial = radialRaw.map(
      (n, i) => n - alongAxis * hole.axis[i]
    ) as Point;
    const cylFrame = add(
      `AXIS2_PLACEMENT_3D('',${add(point(centers[0]))},${axisDir},${add(direction(radial))})`
    );
    const cylSurf = add(`CYLINDRICAL_SURFACE('',${cylFrame},${real(radius)})`);
    const wallLoop = add(
      `EDGE_LOOP('',(${[
        edgeUse(rims[0], false),
        edgeUse(joint, true),
        edgeUse(rims[1], true),
        edgeUse(joint, false),
      ]}))`
    );
    const wallBound = add(`FACE_OUTER_BOUND('',${wallLoop},.T.)`);
    boreFaces.push(add(`ADVANCED_FACE('',(${wallBound}),${cylSurf},.F.)`));
  }
  const caps = capSpecs.map((cap, index) =>
    face(cap.uses, cap.plane, capInner[index])
  );
  const shell = add(`CLOSED_SHELL('',(${[...sides, ...caps, ...boreFaces]}))`);
  return add(`MANIFOLD_SOLID_BREP(${label(name)},${shell})`);
}

function solidOf(add: Add, body: CadBody) {
  if (body.tube) return tubeSolid(add, body.name, body.tube);
  if (body.skin) return skinSolid(add, body.name, body.skin, body.hole);
  return solid(add, body);
}

export function cadStep({ bodies }: CadAssembly, now = new Date()): string {
  const entities: string[] = [];
  const add: Add = (entity) => {
    const id = `#${entities.length + 1}`;
    entities.push(id + " = " + entity + ";");
    return id;
  };
  const app = add(
    "APPLICATION_CONTEXT('core data for automotive mechanical design processes')"
  );
  add(
    `APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${app})`
  );
  const productContext = add(`PRODUCT_CONTEXT('',${app},'mechanical')`);
  const definitionContext = add(
    `PRODUCT_DEFINITION_CONTEXT('part definition',${app},'design')`
  );
  const length = add("(LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.))");
  const angle = add("(NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.))");
  const solidAngle = add(
    "(NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT())"
  );
  const tolerance = add(
    `UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-6),${length},'distance_accuracy_value','')`
  );
  const context = add(
    `(GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${tolerance})) GLOBAL_UNIT_ASSIGNED_CONTEXT((${[length, angle, solidAngle]})) REPRESENTATION_CONTEXT('','3D'))`
  );
  const z = add(direction([0, 0, 1]));
  const x = add(direction([1, 0, 0]));
  const frame = (p: Point) =>
    add(`AXIS2_PLACEMENT_3D('',${add(point(p))},${z},${x})`);
  const origin = frame([0, 0, 0]);
  const product = (name: string, rep: string) => {
    const p = add(
      `PRODUCT(${label(name)},${label(name)},'',(${productContext}))`
    );
    add(`PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(${p}))`);
    const form = add(`PRODUCT_DEFINITION_FORMATION('','',${p})`);
    const def = add(
      `PRODUCT_DEFINITION('design','',${form},${definitionContext})`
    );
    const shape = add(`PRODUCT_DEFINITION_SHAPE('','',${def})`);
    add(`SHAPE_DEFINITION_REPRESENTATION(${shape},${rep})`);
    return def;
  };
  const frames = bodies.map((b) => frame(b.origin));
  const root = add(
    `SHAPE_REPRESENTATION('',(${[origin, ...frames]}),${context})`
  );
  const assembly = product("DRAFT drone assembly", root);
  bodies.forEach((body, i) => {
    const rep = add(
      `ADVANCED_BREP_SHAPE_REPRESENTATION('',(${origin},${solidOf(add, body)}),${context})`
    );
    const def = product(body.name, rep);
    const usage = add(
      `NEXT_ASSEMBLY_USAGE_OCCURRENCE('${i + 1}',${label(body.name)},'',${assembly},${def},$)`
    );
    const placement = add(`PRODUCT_DEFINITION_SHAPE('Placement','',${usage})`);
    const transform = add(
      `ITEM_DEFINED_TRANSFORMATION('','',${origin},${frames[i]})`
    );
    const relation = add(
      `(REPRESENTATION_RELATIONSHIP('','',${rep},${root}) REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION(${transform}) SHAPE_REPRESENTATION_RELATIONSHIP())`
    );
    add(`CONTEXT_DEPENDENT_SHAPE_REPRESENTATION(${relation},${placement})`);
  });
  return [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_DESCRIPTION(('DRAFT. Outside of the airframe, equipment envelopes, spars and booms only. No propeller solids. Not for manufacture.'),'2;1');",
    `FILE_NAME('drone-draft.step','${now.toISOString().slice(0, 19)}',(''),(''),'Ostrich','Ostrich','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN'));",
    "ENDSEC;",
    "DATA;",
    ...entities,
    "ENDSEC;",
    "END-ISO-10303-21;",
  ].join("\n");
}
