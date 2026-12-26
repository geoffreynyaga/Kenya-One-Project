import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  glassSkin,
  patternMetres,
  solidSkin,
} from "../../components/scene/studio";
import {
  loftPoint,
  type Person,
  type Point,
  rad,
  type SceneData,
  sectionPoints,
  type Surface,
  surfacePoint,
  tankSlopes,
} from "./model";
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
  if (b) {
    const g = part("body");
    if (cover) skinGrid(g, cover, 120, 64, (t, w) => loftPoint(b, t, w * tau));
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
      const profile = b.profile ?? "ga";
      const panes: readonly [number, number, number, number][] =
        profile === "transport_bomber"
          ? [
              [0.068, 0.125, 0.18, 1.25],
              [0.13, 0.17, 0.18, 0.95],
            ]
          : profile === "agricultural"
            ? [[0.405, 0.545, 0.2, 1.32]]
            : profile === "sailplane"
              ? [[0.08, 0.34, 0.12, 1.42]]
              : profile === "flying_boat"
                ? [
                    [0.105, 0.175, 0.15, 1.3],
                    [0.185, 0.25, 0.15, 0.85],
                  ]
                : [
                    [0.182, 0.267, 0.115, 1.4],
                    [0.275, 0.36, 0.115, 0.841],
                    [0.371, 0.452, 0.115, 0.841],
                    [0.463, 0.526, 0.115, 0.841],
                  ];
      for (const side of [-1, 1]) {
        for (const [a, end, baseAngle, sweepAngle] of panes) {
          const point = (t: number, w: number): Point => {
            const angle = baseAngle + w * sweepAngle;
            const u =
              a +
              (end - a) * t +
              (sweepAngle > 1.1 ? 0.04 : 0.015) * (1 - t) * w;
            const [x, y, z] = loftPoint(b, u, angle);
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
        if (!internal && profile === "ga")
          skinGrid(g, dark, 75, 1, (t, w) => {
            const [x, y, z] = loftPoint(
              b,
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
  for (const {
    at: [x, y, z],
    size: [l, h, w],
    cylinders,
    kind,
  } of scene.engines ?? []) {
    const g = part("engines");
    if (kind === "turbofan") {
      const nacelle =
        !internal && scene.finish ? solidSkin(scene.finish) : metal;
      const r = Math.min(h, w) / 2;
      // Cylindrical high-bypass turbofan nacelle with intake lip and tapered exhaust.
      skinGrid(g, nacelle, 36, 48, (t, u) => {
        const angle = u * tau;
        const radius =
          t < 0.12
            ? 0.86 + 0.14 * Math.sin((t / 0.12) * (Math.PI / 2))
            : t < 0.72
              ? 1.0 - 0.06 * ((t - 0.12) / 0.6)
              : 0.94 - 0.28 * ((t - 0.72) / 0.28);
        return [
          x + l * t,
          y + r * radius * Math.sin(angle),
          z + r * radius * Math.cos(angle),
        ];
      });
      // Dark fan intake face and central spinner cone.
      oval(g, dark, [x + 0.08 * l, y, z], [l * 0.04, r * 0.82, r * 0.82]);
      oval(g, metal, [x + 0.06 * l, y, z], [l * 0.12, r * 0.22, r * 0.22]);
      // Core exhaust cone extending aft of the bypass nozzle.
      tube(g, dark, [x + 0.82 * l, y, z], [x + 1.08 * l, y, z], r * 0.42, r * 0.16);
      // Pylon strut connecting underwing nacelle up to the wing soffit when applicable.
      if (scene.wing && z !== 0 && y < scene.wing.y) {
        const wingY =
          scene.wing.y + Math.abs(z) * Math.tan(rad(scene.wing.dihedral));
        if (wingY > y + r * 0.6) {
          box(
            g,
            dark,
            [x + 0.52 * l, (y + r * 0.85 + wingY) / 2, z],
            [l * 0.55, Math.max(0.08, wingY - (y + r * 0.85)), r * 0.16],
            0.03
          );
        }
      }
      continue;
    }
    if (!internal && scene.finish) {
      const cowling = solidSkin(scene.finish);
      skinGrid(g, cowling, 36, 48, (t, u) => {
        const angle = u * tau;
        const radius = 0.73 + 0.33 * Math.sin(Math.PI * t ** 0.68);
        return [
          x + l * t,
          y + h * 0.54 * radius * Math.sin(angle),
          z + w * 0.54 * radius * Math.cos(angle),
        ];
      });
      oval(g, dark, [x + 0.045 * l, y, z], [l * 0.044, 0.399 * h, 0.399 * w]);
    }
    if (cylinders) {
      box(g, dark, [x + l * 0.55, y, z], [l * 0.9, h, w * 0.4], h * 0.1);
      for (const side of [-1, 1])
        for (const t of [0.33, 0.69]) {
          const at = x + l * (t + side * 0.038);
          tube(g, dark, [at, y, z], [at, y, z + side * w * 0.46], l * 0.143);
          for (let i = 0; i < 8; i++) {
            const a = z + side * w * (0.22 + 0.028 * i);
            tube(g, metal, [at, y, a], [at, y, a + side * w * 0.013], l * 0.17);
          }
          box(
            g,
            metal,
            [at, y, z + side * w * 0.46],
            [l * 0.31, h * 0.46, w * 0.08],
            0.026
          );
        }
      tube(g, metal, [x, y, z], [x + l * 0.19, y, z], h * 0.16);
    } else box(g, dark, [x + l / 2, y, z], [l, h, w], 0.07);
    if (scene.prop) {
      const g = part("prop"),
        r = scene.prop.diameter / 2,
        hub = scene.prop.hub / 2;
      oval(g, metal, [x, y, z], [hub * 1.35, hub, hub]);
      for (let i = 0; i < scene.prop.blades; i++) {
        const blade = new T.Group();
        g.add(blade);
        blade.position.set(x, y, z);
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
            x,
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
          [x, y, z]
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
  if (internal) {
    root.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.castShadow = false;
        o.receiveShadow = false;
      }
    });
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
