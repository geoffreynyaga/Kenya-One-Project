import type { CadAssembly, CadBody, CadTube } from "./cad";
import { normalOf, type Face, type Point } from "./mesh";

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
  const fail = () =>
    Error(
      `Could not form a closed solid for ${body.name}. Check its dimensions.`
    );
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
        if (edge.start === start || edge.usedTwice) throw fail();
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
  if ([...edges.values()].some((e) => !e.usedTwice)) throw fail();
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
      `ADVANCED_BREP_SHAPE_REPRESENTATION('',(${origin},${body.tube ? tubeSolid(add, body.name, body.tube) : solid(add, body)}),${context})`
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
    "FILE_DESCRIPTION(('DRAFT. Faceted airframe, equipment envelopes and boom tubes only. No propeller solids. Not for manufacture.'),'2;1');",
    `FILE_NAME('drone-draft.step','${now.toISOString().slice(0, 19)}',(''),(''),'Ostrich','Ostrich','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN'));",
    "ENDSEC;",
    "DATA;",
    ...entities,
    "ENDSEC;",
    "END-ISO-10303-21;",
  ].join("\n");
}
