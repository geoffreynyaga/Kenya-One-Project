import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  glassSkin,
  patternMetres,
  solidSkin,
} from "../../components/scene/studio";
import {
  frame,
  loftPoint,
  type Engine,
  type Person,
  type Point,
  type SceneData,
  sectionPoints,
  type Surface,
  surfacePoint,
  tankSlopes,
} from "./model";
import { FIREWALL_MIN_CLEARANCE_M } from "./enginePlacement";
import type { Skin } from "./types";

const tau = Math.PI * 2;
const v = (p: Point) => new T.Vector3(...p);
const paint = (color: number, metalness = 0.1, roughness = 0.5) =>
  new T.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    side: T.DoubleSide,
  });

function mesh(
  parent: T.Object3D,
  geometry: T.BufferGeometry,
  material: T.Material,
  point: Point = [0, 0, 0]
) {
  const obj = new T.Mesh(geometry, material);
  obj.position.set(...point);
  obj.castShadow = !material.transparent;
  obj.receiveShadow = true;
  parent.add(obj);
  return obj;
}
function oval(group: T.Object3D, mat: T.Material, p: Point, r: Point) {
  const o = mesh(group, new T.SphereGeometry(1, 24, 16), mat, p);
  o.scale.set(...r);
  return o;
}
function box(
  group: T.Object3D,
  mat: T.Material,
  p: Point,
  size: Point,
  r = 0.015
) {
  return mesh(group, new RoundedBoxGeometry(...size, 2, r), mat, p);
}
function tube(
  group: T.Object3D,
  mat: T.Material,
  a: Point,
  b: Point,
  r: number,
  end = r
) {
  const dir = v(b).sub(v(a));
  const o = mesh(group, new T.CylinderGeometry(end, r, dir.length(), 20), mat);
  o.position.lerpVectors(v(a), v(b), 0.5);
  o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
  return o;
}
function line(g: T.Object3D, points: Point[], color = 0x43515c) {
  const l = new T.Line(
    new T.BufferGeometry().setFromPoints(points.map(v)),
    new T.LineBasicMaterial({ color, transparent: true, opacity: 0.78 })
  );
  g.add(l);
  return l;
}
const sample = (steps: number, fn: (t: number) => Point) =>
  Array.from({ length: steps + 1 }, (_, i) => fn(i / steps));

// Indexed strips share normals. Map in physical units so a longer wing
// does not enlarge the weave. Close each tip separately for a crisp edge.
function skinGrid(
  g: T.Object3D,
  mat: T.Material,
  n: number,
  m: number,
  point: (u: number, v: number) => Point
) {
  const positions: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  const rows = Array<number>(m + 1).fill(0);
  for (let i = 0; i <= n; i++) {
    let across = 0;
    for (let j = 0; j <= m; j++) {
      const k = i * (m + 1) + j;
      const p = point(i / n, j / m);
      if (i)
        rows[j] += v(p).distanceTo(
          new T.Vector3().fromArray(positions, 3 * (k - m - 1))
        );
      if (j)
        across += v(p).distanceTo(
          new T.Vector3().fromArray(positions, 3 * (k - 1))
        );
      uv.push(
        rows[j] / patternMetres("carbon"),
        across / patternMetres("carbon")
      );
      positions.push(...p);
      if (i && j) index.push(k - m - 2, k - m - 1, k, k - m - 2, k, k - 1);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return mesh(g, geo, mat);
}

function surface(
  g: T.Group,
  s: Surface,
  cover: T.Material | null,
  internal: boolean
) {
  const profile = sectionPoints(s);
  const coords = profile.map(([x, y]) => new T.Vector2(x, y));
  const indices = T.ShapeUtils.triangulateShape(coords, []).flat();
  const alloy = paint(0x80949c, 0.55),
    spar = paint(0x4f5c64, 0.45);
  for (const side of s.vertical ? [1] : [-1, 1]) {
    const point = (t: number, i: number) =>
      surfacePoint(
        s,
        ...(profile[i % profile.length] as [number, number]),
        t,
        side
      );
    const foil = (t: number, mat: T.Material) => {
      const geo = new T.BufferGeometry().setFromPoints(
        profile.map((_, i) => v(point(t, i)))
      );
      geo.setIndex(indices);
      geo.setAttribute("uv", new T.Float32BufferAttribute(profile.flat(), 2));
      geo.computeVertexNormals();
      mesh(g, geo, mat);
    };
    if (cover) {
      skinGrid(g, cover, 18, profile.length, (u, w) =>
        point(u, Math.round(w * profile.length))
      );
      foil(1, cover);
    }
    if (!cover || internal) {
      for (const i of [0, Math.floor(profile.length / 2)])
        line(
          g,
          sample(24, (t) => point(t, i))
        );
      for (const t of [0, 1])
        line(
          g,
          sample(profile.length, (w) =>
            point(t, Math.round(w * profile.length))
          )
        );
      if (s.ribs) {
        for (let i = 0; i < s.ribs; i++) {
          const t = s.ribs === 1 ? 0 : i / (s.ribs - 1);
          foil(t, alloy);
          line(
            g,
            sample(profile.length, (w) =>
              point(t, Math.round(w * profile.length))
            )
          );
        }
        for (const x of [0.24, 0.68]) {
          skinGrid(g, spar, 24, 1, (t, k) =>
            surfacePoint(
              s,
              x,
              (k - 0.5) * s.ratio * (x < 0.5 ? 0.82 : 0.46),
              t,
              side
            )
          );
          for (const sign of [-1, 1])
            line(
              g,
              sample(24, (t) =>
                surfacePoint(
                  s,
                  x,
                  sign * s.ratio * (x < 0.5 ? 0.41 : 0.23),
                  t,
                  side
                )
              )
            );
        }
      }
    }
  }
}

function occupant(group: T.Group, { at, height, pilot }: Person) {
  const g = new T.Group();
  g.position.set(...at);
  g.scale.setScalar(height);
  group.add(g);
  const seat = paint(0x4c5357),
    cloth = paint(pilot ? 0xe4a22f : 0x489d94),
    joint = paint(0x273039),
    skin = paint(0xe2be94);
  box(g, seat, [-0.14, -0.055, 0], [0.49, 0.11, 0.49], 0.05);
  box(g, seat, [0.124, 0.3, 0], [0.1, 0.78, 0.46], 0.05).rotation.z = -0.11;
  box(g, seat, [0.17, 0.73, 0], [0.13, 0.19, 0.29], 0.06);
  oval(g, cloth, [0, 0.15, 0], [0.135, 0.14, 0.188]);
  tube(g, cloth, [0, 0.17, 0], [0.035, 0.63, 0], 0.126, 0.184).scale.z = 1.08;
  oval(g, cloth, [0.027, 0.62, 0], [0.132, 0.109, 0.237]);
  tube(g, skin, [0.02, 0.65, 0], [0, 0.82, 0], 0.068);
  oval(g, skin, [-0.018, 0.873, 0], [0.11, 0.127, 0.098]);
  oval(g, joint, [-0.004, 0.922, 0], [0.108, 0.083, 0.103]);
  oval(g, skin, [-0.12, 0.863, 0], [0.026, 0.027, 0.018]);
  for (const sign of [-1, 1]) {
    const leg = 0.113 * sign,
      arm = 0.212 * sign;
    const knee: Point = [-0.45, 0.096, leg],
      ankle: Point = [-0.54, -0.32, leg];
    tube(g, joint, [-0.024, 0.109, leg], knee, 0.094, 0.075);
    oval(g, joint, knee, [0.078, 0.078, 0.078]);
    tube(g, joint, knee, ankle, 0.069, 0.047);
    box(g, joint, [-0.593, -0.364, leg], [0.228, 0.105, 0.103], 0.044);
    const elbow: Point = [-0.058, 0.334, arm],
      wrist: Point = [-0.335, pilot ? 0.51 : 0.26, arm * 0.72];
    tube(g, cloth, [0.02, 0.617, arm * 0.88], elbow, 0.072, 0.054);
    oval(g, cloth, elbow, [0.056, 0.056, 0.056]);
    tube(g, cloth, elbow, wrist, 0.055, 0.037);
    oval(g, skin, wrist, [0.068, 0.041, 0.042]);
    tube(
      g,
      joint,
      [-0.086, 0.655, arm * 0.58],
      [-0.134, 0.22, sign * 0.075],
      0.014
    );
  }
}

export function buildAircraft(
  scene: SceneData,
  skin: Skin,
  discs: boolean,
  selected: string | null
) {
  const root = new T.Group();
  const part = (id: string) => {
    const g = new T.Group();
    g.name = id;
    root.add(g);
    return g;
  };
  const internal = skin !== "solid";
  const cover =
    skin === "open"
      ? null
      : (internal && glassSkin()) || solidSkin(scene.finish ?? undefined);
  const metal = paint(0xb6bdc1, 0.72, 0.29),
    rubber = paint(0x25292d),
    dark = paint(0x40505a, 0.52);
  const b = scene.body;
  const noseEngine =
    scene.engines?.length === 1 &&
    (scene.engines[0].mount ?? "nose-buried") === "nose-buried"
      ? scene.engines[0]
      : null;

  const bodyPoint = (t: number, angle: number): Point => {
    if (!b) return [0, 0, 0];
    const base = loftPoint(b, t, angle);
    if (!noseEngine || internal) return base;
    const [ex, ey] = noseEngine.at;
    const [el, eh, ew] = noseEngine.size;
    const xFw = Math.min(
      b.length * 0.35,
      Math.max(ex + el + FIREWALL_MIN_CLEARANCE_M, b.length * 0.14)
    );
    const x = t * b.length;
    if (x >= xFw) return base;
    const f = frame(b, t);
    const u = Math.max(0, Math.min(1, x / xFw));
    const blend = u * u * (3 - 2 * u);
    const hubR = scene.prop ? scene.prop.hub * 0.55 : Math.min(eh, ew) * 0.2;
    const cowlRy = Math.min(b.depth * 0.48, Math.max(hubR * 1.15, eh * 0.46));
    const cowlRz = Math.min(b.width * 0.48, Math.max(hubR * 1.15, ew * 0.48));
    const lip = u < 0.15 ? 0.72 + 0.28 * Math.sin((u / 0.15) * (Math.PI / 2)) : 1;
    const cy = ey * (1 - blend) + f.y * blend;
    const ry = Math.max(f.ry, cowlRy * lip * (1 - blend) + f.ry * blend);
    const rz = Math.max(f.rz, cowlRz * lip * (1 - blend) + f.rz * blend);
    const tip = t === 0 ? 0 : 1;
    return [x, cy + ry * tip * Math.sin(angle), rz * tip * Math.cos(angle)];
  };

  if (b) {
    const g = part("body");
    if (cover) skinGrid(g, cover, 120, 64, (t, w) => bodyPoint(t, w * tau));
    for (const angle of [0, Math.PI, tau * 0.75, tau * 0.25]) {
      if (internal)
        line(
          g,
          sample(90, (t) => loftPoint(b, t, angle)),
          0x8a989e
        );
    }
    for (const station of [0.155, 0.274, 0.372, 0.474, 0.566, 0.714, 0.88]) {
      if (internal)
        line(
          g,
          sample(72, (t) => loftPoint(b, station, t * tau)),
          0x677983
        );
    }
    if (skin !== "open") {
      const window = paint(0x294452, 0.32, 0.17);
      window.transparent = true;
      window.opacity = internal ? 0.12 : 0.9;
      for (const side of [-1, 1]) {
        for (const [a, end] of [
          [0.182, 0.267],
          [0.275, 0.36],
          [0.371, 0.452],
          [0.463, 0.526],
        ]) {
          const point = (t: number, w: number): Point => {
            const angle = 0.115 + w * (a < 0.2 ? 1.4 : 0.841);
            const u =
              a + (end - a) * t + (a < 0.2 ? 0.05 : 0.015) * (1 - t) * w;
            const [x, y, z] = bodyPoint(u, angle);
            return [
              x,
              y + 0.008 * Math.sin(angle),
              side * (z + 0.008 * Math.cos(angle)),
            ];
          };
          skinGrid(g, window, 18, 14, point);
          if (!internal)
            line(
              g,
              [
                ...sample(18, (i) => point(i, 0)),
                ...sample(14, (i) => point(1, i)),
                ...sample(18, (i) => point(1 - i, 1)),
                ...sample(14, (i) => point(0, 1 - i)),
              ],
              0x182932
            );
        }
        if (!internal)
          skinGrid(g, dark, 75, 1, (t, w) => {
            const [x, y, z] = bodyPoint(
              0.09 + 0.84 * t,
              -0.065 + 0.14 * t - 0.055 * (1 - t) * w
            );
            return [x, y, side * (z + 0.005)];
          });
      }
    }
  }
  for (const id of ["wing", "tail", "fin"] as const) {
    const surfaceData = scene[id];
    if (surfaceData) surface(part(id), surfaceData, cover, internal);
  }
  if (scene.people) {
    const g = part("people");
    scene.people.forEach((person) => occupant(g, person));
  }
  if (scene.cabin && (internal || !b || selected === "cabin")) {
    const g = part("cabin"),
      { floor, width, height } = scene.cabin;
    const xs = new Set(
      scene.people?.map((p) => p.at[0]) ?? [b ? b.length * 0.35 : 0]
    );
    for (const x of xs) {
      line(
        g,
        [
          [x, floor, -width / 2],
          [x, floor, width / 2],
          [x, floor + height, width / 2],
          [x, floor + height, -width / 2],
          [x, floor, -width / 2],
        ],
        0x4074bd
      );
    }
  }
  if (scene.tanks) {
    const g = part("tanks"),
      fuel = paint(0xc8872d, 0.42);
    for (const {
      at: [x, y, z],
      size: [l, h, w],
    } of scene.tanks) {
      const [kx, ky] = tankSlopes(z, scene.wing);
      const shear = new T.Matrix4().set(
        1,
        0,
        kx,
        0,
        0,
        1,
        ky,
        0,
        0,
        0,
        1,
        0,
        0,
        0,
        0,
        1
      );
      const bodyGeo = new RoundedBoxGeometry(
        l,
        h,
        w,
        2,
        Math.min(l, h, w) * 0.16
      );
      if (kx || ky) bodyGeo.applyMatrix4(shear);
      mesh(g, bodyGeo, fuel, [x, y, z]);
      for (const band of [-1, 1]) {
        const dz = band * w * 0.31;
        const bandGeo = new RoundedBoxGeometry(
          l * 1.005,
          h * 1.02,
          w * 0.035,
          2,
          0.015
        );
        if (kx || ky) bandGeo.applyMatrix4(shear);
        mesh(g, bandGeo, dark, [x + kx * dz, y + ky * dz, z + dz]);
      }
      tube(
        g,
        metal,
        [x, y + h * 0.47, z],
        [x, y + h * 0.54, z],
        Math.min(l, w) * 0.09
      );
    }
  }
  const drawEngineCore = (g: T.Group, engine: Engine) => {
    const [x, y, z] = engine.at;
    const [l, h, w] = engine.size;
    const kind = engine.kind ?? "piston";
    const mount = engine.mount ?? (z === 0 ? "nose-buried" : "wing-pod");

    if (kind === "turbofan") {
      const r = Math.min(h, w) * 0.46;
      tube(g, dark, [x + l * 0.04, y, z], [x + l * 0.42, y, z], r, r * 0.96);
      tube(
        g,
        metal,
        [x + l * 0.42, y, z],
        [x + l * 0.88, y, z],
        r * 0.68,
        r * 0.56
      );
      tube(
        g,
        dark,
        [x + l * 0.88, y, z],
        [x + l * 1.06, y, z],
        r * 0.54,
        r * 0.24
      );
      oval(g, metal, [x + l * 0.06, y, z], [r * 0.35, r * 0.28, r * 0.28]);
    } else if (kind === "turboprop") {
      const r = Math.min(h, w) * 0.44;
      tube(g, metal, [x, y, z], [x + l * 0.24, y, z], r * 0.34, r * 0.78);
      tube(
        g,
        dark,
        [x + l * 0.24, y, z],
        [x + l * 0.86, y, z],
        r * 0.82,
        r * 0.88
      );
      tube(
        g,
        metal,
        [x + l * 0.86, y, z],
        [x + l, y, z],
        r * 0.84,
        r * 0.64
      );
      for (const side of [-1, 1]) {
        tube(
          g,
          metal,
          [x + l * 0.34, y, z + side * r * 0.6],
          [x + l * 0.44, y - r * 0.15, z + side * r * 1.02],
          r * 0.16
        );
      }
    } else {
      const pairs = (engine.cylinders ?? 4) >= 6 ? 3 : 2;
      const bankFractions = pairs === 3 ? [0.28, 0.52, 0.76] : [0.34, 0.68];
      box(
        g,
        dark,
        [x + l * 0.54, y, z],
        [l * 0.82, h * 0.76, w * 0.38],
        Math.min(l, h, w) * 0.08
      );
      const cylR = Math.min(l * (pairs === 3 ? 0.1 : 0.135), h * 0.26);
      for (const side of [-1, 1]) {
        for (const t of bankFractions) {
          const at = x + l * (t + side * 0.025);
          tube(g, dark, [at, y, z], [at, y, z + side * w * 0.43], cylR);
          for (let i = 0; i < 6; i++) {
            const a = z + side * w * (0.21 + 0.032 * i);
            tube(
              g,
              metal,
              [at, y, a],
              [at, y, a + side * w * 0.014],
              cylR * 1.16
            );
          }
          box(
            g,
            metal,
            [at, y, z + side * w * 0.44],
            [cylR * 2.1, h * 0.42, w * 0.075],
            Math.min(cylR, h) * 0.14
          );
        }
      }
      tube(g, metal, [x, y, z], [x + l * 0.18, y, z], Math.min(h, w) * 0.13);
    }

    if (mount === "nose-buried" && engine.firewallX !== undefined) {
      const fwX = engine.firewallX;
      const fwFrame =
        b && fwX > 0 && fwX < b.length ? frame(b, fwX / b.length) : null;
      const fwH = fwFrame ? fwFrame.ry * 1.55 : h * 1.05;
      const fwW = fwFrame ? fwFrame.rz * 1.55 : w * 1.05;
      const fwY = fwFrame ? fwFrame.y : y;
      box(
        g,
        metal,
        [fwX, fwY, z],
        [Math.max(0.014, l * 0.02), fwH, fwW],
        0.008
      );
      const rearX = x + l * 0.92;
      const strutR = Math.max(0.01, Math.min(h, w) * 0.024);
      for (const sy of [-1, 1]) {
        for (const sz of [-1, 1]) {
          tube(
            g,
            dark,
            [rearX, y + sy * h * 0.28, z + sz * w * 0.22],
            [fwX, fwY + sy * fwH * 0.36, z + sz * fwW * 0.36],
            strutR
          );
        }
      }
    }
  };

  for (const engine of scene.engines ?? []) {
    const [x, y, z] = engine.at;
    const [l, h, w] = engine.size;
    const kind = engine.kind ?? "piston";
    const mount = engine.mount ?? (z === 0 ? "nose-buried" : "wing-pod");
    const isPodded = mount !== "nose-buried" && mount !== "rear-buried";
    const isBuriedNose = mount === "nose-buried";
    const g = part("engines");

    if (!internal) {
      const cowlMat = solidSkin(scene.finish ?? undefined);
      if (isBuriedNose && b) {
        const intakeW = Math.min(w * 0.42, b.width * 0.32);
        const intakeH = Math.min(h * 0.16, b.depth * 0.12);
        oval(
          g,
          dark,
          [x + Math.max(0.02, l * 0.04), y - Math.min(h, b.depth) * 0.22, z],
          [Math.max(0.02, l * 0.04), intakeH, intakeW]
        );
      } else if (kind === "turbofan") {
        const rH = h * 0.56;
        const rW = w * 0.56;
        skinGrid(g, cowlMat, 36, 48, (t, u) => {
          const angle = u * tau;
          const profile =
            t < 0.15
              ? 0.88 + 0.12 * Math.sin((t / 0.15) * (Math.PI / 2))
              : 1 - 0.18 * ((t - 0.15) / 0.85) ** 1.6;
          return [
            x + l * t,
            y + rH * profile * Math.sin(angle),
            z + rW * profile * Math.cos(angle),
          ];
        });
        oval(g, dark, [x + l * 0.06, y, z], [l * 0.04, rH * 0.82, rW * 0.82]);
        oval(
          g,
          metal,
          [x + l * 0.09, y, z],
          [l * 0.09, rH * 0.22, rW * 0.22]
        );
        tube(
          g,
          dark,
          [x + l * 0.94, y, z],
          [x + l * 1.14, y, z],
          Math.min(rH, rW) * 0.72,
          Math.min(rH, rW) * 0.44
        );
      } else {
        const nacLen = isPodded ? l * 1.32 : l * 1.05;
        skinGrid(g, cowlMat, 36, 48, (t, u) => {
          const angle = u * tau;
          const rScale =
            t < 0.14
              ? 0.68 + 0.36 * Math.sin((t / 0.14) * (Math.PI / 2))
              : t < 0.72
                ? 1.04
                : 1.04 * Math.cos(((t - 0.72) / 0.28) * (Math.PI / 2) * 0.92);
          return [
            x + nacLen * t,
            y + h * 0.56 * rScale * Math.sin(angle),
            z + w * 0.56 * rScale * Math.cos(angle),
          ];
        });
        oval(
          g,
          dark,
          [x + Math.max(0.02, l * 0.04), y, z],
          [l * 0.035, h * 0.36, w * 0.36]
        );
      }
    } else {
      drawEngineCore(g, engine);
      if (skin === "transparent" && isPodded) {
        const nacLen = kind === "turbofan" ? l : l * 1.3;
        skinGrid(g, glassSkin(), 24, 32, (t, u) => {
          const angle = u * tau;
          const rScale =
            kind === "turbofan"
              ? 1 - 0.16 * t * t
              : 0.76 + 0.28 * Math.sin(Math.PI * t ** 0.72);
          return [
            x + nacLen * t,
            y + h * 0.56 * rScale * Math.sin(angle),
            z + w * 0.56 * rScale * Math.cos(angle),
          ];
        });
      }
    }

    if (isPodded) {
      const pylonMat = internal ? dark : solidSkin(scene.finish ?? undefined);
      const px = x + l * 0.52;
      if (mount === "rear-fuselage-pod" && b && Math.abs(z) > 0.01) {
        const f = frame(b, Math.max(0, Math.min(1, px / b.length)));
        const side = Math.sign(z);
        const innerZ = side * f.rz * 0.85;
        const outerZ = z - side * w * 0.45;
        if (Math.abs(outerZ - innerZ) > 0.02) {
          box(
            g,
            pylonMat,
            [px, y, (innerZ + outerZ) / 2],
            [l * 0.55, Math.max(0.06, h * 0.18), Math.abs(outerZ - innerZ)],
            0.02
          );
        }
      } else if (mount === "over-fuselage-pod" && b) {
        const f = frame(b, Math.max(0, Math.min(1, px / b.length)));
        const topY = f.y + f.ry * 0.82;
        const botY = y - h * 0.45;
        if (botY > topY + 0.02) {
          box(
            g,
            pylonMat,
            [px, (topY + botY) / 2, z],
            [l * 0.5, botY - topY, Math.max(0.07, w * 0.18)],
            0.02
          );
        }
      } else if (
        (mount === "under-wing-pod" ||
          mount === "over-wing-pod" ||
          mount === "wing-pod") &&
        scene.wing &&
        Math.abs(z) <= scene.wing.reach
      ) {
        const spanFrac = Math.abs(z) / Math.max(scene.wing.reach, 1e-4);
        const wingY =
          scene.wing.y +
          spanFrac *
            scene.wing.reach *
            Math.tan((scene.wing.dihedral * Math.PI) / 180);
        const gap = Math.abs(wingY - y) - h * 0.42;
        if (gap > 0.02) {
          const midY = (wingY + y + Math.sign(wingY - y) * h * 0.42) / 2;
          box(
            g,
            pylonMat,
            [px, midY, z],
            [l * 0.55, gap, Math.max(0.07, w * 0.18)],
            0.02
          );
        }
      }
    }

    if (scene.prop && kind !== "turbofan") {
      const g = part("prop"),
        r = scene.prop.diameter / 2,
        hub = scene.prop.hub / 2;
      const pusher = mount === "rear-buried";
      const propX = pusher ? x + l : x;
      const dir = pusher ? 1 : -1;
      oval(g, metal, [propX + dir * hub * 0.55, y, z], [hub * 1.25, hub, hub]);
      for (let i = 0; i < scene.prop.blades; i++) {
        const blade = new T.Group();
        g.add(blade);
        blade.position.set(propX, y, z);
        blade.rotation.x = (tau * i) / scene.prop.blades + 0.55;
        const point = (t: number, a: number): Point => {
          const chord =
            r *
            (0.028 + 0.044 * Math.sin(Math.PI * Math.pow(t, 0.72))) *
            Math.sqrt(1 - t ** 8);
          const twist = 1.02 - 0.74 * t;
          const u = chord * Math.cos(a * tau),
            v = chord * 0.156 * Math.sin(a * tau);
          return [
            u * Math.sin(twist) + v * Math.cos(twist),
            hub * 0.64 + t * (r - hub * 0.64),
            u * Math.cos(twist) - v * Math.sin(twist) + r * 0.038 * t * t,
          ];
        };
        skinGrid(blade, rubber, 30, 12, (t, a) => point(t * 0.916, a));
        skinGrid(blade, paint(0xf2bf45), 10, 12, (t, a) =>
          point(0.916 + 0.084 * t, a)
        );
      }
      if (discs) {
        line(
          g,
          sample(96, (t) => [
            propX,
            y + r * Math.cos(t * tau),
            z + r * Math.sin(t * tau),
          ]),
          0x708998
        );
        const disc = mesh(
          g,
          new T.CircleGeometry(r, 96),
          new T.MeshBasicMaterial({
            side: T.DoubleSide,
            color: 0x6694ad,
            transparent: true,
            opacity: 0.085,
            depthWrite: false,
          }),
          [propX, y, z]
        );
        disc.rotation.y = Math.PI / 2;
        disc.userData.ignore = true;
      }
    }
  }
  const { gear } = scene;
  if (gear) {
    const g = part("gear"),
      r = gear.diameter / 2,
      w = gear.width,
      y = gear.axle;
    for (const z of [0, -gear.track / 2, gear.track / 2]) {
      const x = z ? gear.main : gear.nose,
        h = z ? gear.mainLeg : gear.noseLeg;
      const tyre = mesh(
        g,
        new T.TorusGeometry(r * 0.71, r * 0.29, 20, 56),
        rubber,
        [x, y, z]
      );
      tyre.scale.z = w / (r * 0.58);
      tube(g, metal, [x, y, z - w * 0.44], [x, y, z + w * 0.44], r * 0.47);
      tube(g, dark, [x, y, z - w * 0.52], [x, y, z + w * 0.52], r * 0.21);
      const offset = z + (z > 0 ? -1 : 1) * w * 0.61;
      tube(g, metal, [x, y, z], [x, y, offset], w * 0.18);
      tube(g, metal, [x, y, offset], [x, y + h, offset], w * 0.14);
      tube(g, dark, [x, y + h * 0.44, offset], [x, y + h, offset], w * 0.225);
    }
  }
  for (const child of root.children) {
    if (selected && child.name === selected) {
      const bounds = new T.Box3().setFromObject(child);
      if (!bounds.isEmpty()) {
        const outline = new T.Box3Helper(bounds, 0x445669);
        outline.userData.ignore = true;
        root.add(outline);
      }
    }
  }
  return root;
}

export function disposeTree(root: T.Object3D) {
  const materials = new Set<T.Material>();
  root.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Line) {
      o.geometry.dispose();
      for (const mat of Array.isArray(o.material) ? o.material : [o.material])
        materials.add(mat);
    }
  });
  for (const mat of materials) {
    for (const t of Object.values(mat)) if (t instanceof T.Texture) t.dispose();
    mat.dispose();
  }
}
