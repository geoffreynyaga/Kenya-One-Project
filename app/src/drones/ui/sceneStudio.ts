import * as T from "three";

import { coveringOf, type Covering } from "../model/materials";

/** A room with a pale floor and three soft lamps, for reflections. */
export function studioLight(renderer: T.WebGLRenderer) {
  const room = new T.Scene();
  const sky = new T.SphereGeometry(10, 32, 24);
  const at = sky.getAttribute("position");
  const colors: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const up = at.getZ(i) / 10;
    const level = up > 0 ? 0.5 + 0.55 * up : 0.5 + 0.14 * up;
    colors.push(level, level * 0.985, level * 0.96);
  }
  sky.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  room.add(
    new T.Mesh(
      sky,
      new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })
    )
  );
  const lamp = (
    [width, height]: [number, number],
    position: [number, number, number],
    power: number
  ) => {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(width, height),
      new T.MeshBasicMaterial({
        color: new T.Color(1, 1, 1).multiplyScalar(power),
        side: T.DoubleSide,
      })
    );
    mesh.position.set(...position);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  lamp([10, 2.2], [0, 0, 7], 5);
  lamp([2, 7], [-6, -5, 3.5], 5);
  lamp([1.4, 6], [5, 6, 3], 3.5);
  const maker = new T.PMREMGenerator(renderer);
  const target = maker.fromScene(room, 0.02);
  maker.dispose();
  room.traverse((item) => {
    if (item instanceof T.Mesh) {
      item.geometry.dispose();
      item.material.dispose();
    }
  });
  return target;
}

const TOW_PIXELS = 16;
const TOWS = 4;
/** Two millimetre tows, the usual 3K cloth. */
const CLOTH_METRES = 0.002 * TOWS;
const FOAM_METRES = 0.05;
const WOOD_METRES = 0.15;

function texture(
  size: number,
  colour: boolean,
  pixel: (x: number, y: number) => number[]
) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      data.set(
        [...pixel(x, y).map((n) => Math.round(n * 255)), 255],
        4 * (y * size + x)
      );
  const map = new T.DataTexture(data, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  if (colour) map.colorSpace = T.SRGBColorSpace;
  map.needsUpdate = true;
  return map;
}

/**
 * Woven cloth. In a 2×2 twill each tow passes over two and under two. In a
 * plain weave it passes over one and under one.
 */
function weave(plain: boolean) {
  const size = TOW_PIXELS * TOWS;
  const cell = (x: number, y: number) => {
    const [i, j] = [x, y].map((n) => Math.floor(n / TOW_PIXELS));
    const [u, v] = [x, y].map(
      (n) => ((n % TOW_PIXELS) + 0.5) / TOW_PIXELS - 0.5
    );
    const lengthwise = plain ? (i + j) % 2 === 0 : (i + j) % TOWS < 2;
    return { lengthwise, u, v };
  };
  // Glass tows are clear enough that the two directions look nearly alike.
  const [crosswise, gap] = plain ? [0.8, 0.45] : [0.72, 0.55];
  return {
    map: texture(size, true, (x, y) => {
      const { lengthwise, u, v } = cell(x, y);
      const edge = 1 - gap * (2 * Math.abs(lengthwise ? v : u)) ** 4;
      return Array(3).fill((lengthwise ? 0.98 : crosswise) * edge);
    }),
    normalMap: texture(size, false, (x, y) => {
      const { lengthwise, u, v } = cell(x, y);
      const lean = 0.9 * (lengthwise ? v : u);
      const up = Math.sqrt(1 - lean * lean);
      return [lengthwise ? 0 : lean, lengthwise ? lean : 0, up].map(
        (n) => (n + 1) / 2
      );
    }),
  };
}

/** Wood sheet, as wavy lines of grain along the first direction. */
function grain() {
  const size = 256;
  const turn = (2 * Math.PI) / size;
  return {
    map: texture(size, true, (x, y) => {
      const wave = 2 * Math.sin(x * turn) + Math.sin(2 * x * turn + 1);
      const at = (y + wave) * turn;
      const line =
        Math.sin(9 * at) + Math.sin(23 * at + 2) + Math.sin(47 * at + 4);
      const shade = 0.9 + 0.033 * line;
      return [shade, shade * 0.985, shade * 0.95];
    }),
  };
}

/** Moulded beads, as rounded cells around scattered points. */
function beads() {
  const size = 128;
  const across = 10;
  const spot = (i: number, j: number) => {
    const wrap = (n: number) => (n + across) % across;
    const seed = Math.sin(wrap(i) * 127.1 + wrap(j) * 311.7) * 43758.5;
    const other = Math.sin(wrap(i) * 269.5 + wrap(j) * 183.3) * 43758.5;
    return [i + seed - Math.floor(seed), j + other - Math.floor(other)];
  };
  return {
    normalMap: texture(size, false, (px, py) => {
      const [x, y] = [px, py].map((n) => (n / size) * across);
      let best = [0, 0, Infinity];
      for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++)
        for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
          const [sx, sy] = spot(i, j);
          const far = Math.hypot(x - sx, y - sy);
          if (far < best[2]) best = [x - sx, y - sy, far];
        }
      const [nx, ny] = [best[0], best[1]].map((n) =>
        Math.max(-0.7, Math.min(0.7, n * 0.6))
      );
      return [nx, ny, Math.sqrt(1 - Math.min(0.98, nx * nx + ny * ny))].map(
        (n) => (n + 1) / 2
      );
    }),
  };
}

/** Metres of surface covered by one repeat of the covering's pattern. */
export function patternMetres(material?: string) {
  const covering = coveringOf(material);
  if (covering === "foam") return FOAM_METRES;
  return covering === "wood" ? WOOD_METRES : CLOTH_METRES;
}

/** The covering of a solid airframe, or of a tube. */
export function solidSkin(material?: string) {
  const covering = coveringOf(material);
  const common = {
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  };
  const cloth = {
    roughness: 0.46,
    normalScale: new T.Vector2(0.7, 0.7),
    clearcoat: 1,
    clearcoatRoughness: 0.07,
  };
  const looks: Record<Covering, () => T.MeshPhysicalMaterialParameters> = {
    carbon: () => ({ ...cloth, ...weave(false), color: 0x5a5f66 }),
    aramid: () => ({ ...cloth, ...weave(false), color: 0xc79a3c }),
    glass: () => ({ ...cloth, ...weave(true), color: 0xc8cfba }),
    foam: () => ({
      ...beads(),
      color: 0xeeece6,
      roughness: 0.92,
      normalScale: new T.Vector2(0.5, 0.5),
    }),
    wood: () => ({ ...grain(), color: 0xdac8a8, roughness: 0.78 }),
    metal: () => ({ color: 0xc3c8cc, metalness: 0.9, roughness: 0.34 }),
    paint: () => ({
      color: 0xd9dbd9,
      roughness: 0.42,
      clearcoat: 0.6,
      clearcoatRoughness: 0.2,
    }),
  };
  return new T.MeshPhysicalMaterial({ ...common, ...looks[covering]() });
}

/** Clear where the surface faces the viewer and denser where it turns away. */
export const glassSkin = () =>
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { tint: { value: new T.Color(0x3d5560) } },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 at = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalMatrix * normal;
        vView = isOrthographic ? vec3(0.0, 0.0, 1.0) : -at.xyz;
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float facing = abs(dot(normalize(vNormal), normalize(vView)));
        float alpha = 0.07 + 0.6 * pow(1.0 - facing, 2.4);
        gl_FragColor = vec4(tint, alpha);
        #include <colorspace_fragment>
      }`,
  });

/** A floor that takes the shadow, ruled every 0.1 m and more darkly every metre. */
export function createFloor() {
  const floor = new T.Group();
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.ShadowMaterial({ opacity: 0.2, color: 0x2a2620, depthWrite: false })
  );
  shadow.receiveShadow = true;
  const grid = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { reach: { value: 1 }, middle: { value: new T.Vector2() } },
      vertexShader: `
        varying vec2 vAt;
        void main() {
          vec4 at = modelMatrix * vec4(position, 1.0);
          vAt = at.xy;
          gl_Position = projectionMatrix * viewMatrix * at;
        }`,
      fragmentShader: `
        uniform float reach;
        uniform vec2 middle;
        varying vec2 vAt;
        float ruled(float gap) {
          vec2 at = vAt / gap;
          vec2 width = fwidth(at);
          vec2 near = abs(fract(at - 0.5) - 0.5) / width;
          float line = 1.0 - min(min(near.x, near.y), 1.0);
          return line * (1.0 - smoothstep(0.15, 0.5, max(width.x, width.y)));
        }
        void main() {
          float fade = 1.0 - smoothstep(0.25, 1.0, length(vAt - middle) / reach);
          float alpha = max(ruled(0.1) * 0.09, ruled(1.0) * 0.26) * fade;
          gl_FragColor = vec4(0.08, 0.09, 0.1, alpha);
        }`,
    })
  );
  shadow.renderOrder = -2;
  grid.renderOrder = -1;
  floor.add(shadow, grid);
  return {
    floor,
    /** Puts the floor under an aircraft `span` metres across. */
    place(middle: T.Vector3, height: number, span: number) {
      const reach = span * 1.35;
      floor.position.set(middle.x, middle.y, height);
      floor.scale.setScalar(reach * 2);
      grid.material.uniforms.reach.value = reach;
      grid.material.uniforms.middle.value.set(middle.x, middle.y);
    },
  };
}

/** Faces meeting at a sharper angle than this keep their edge, in radians. */
const CREASE = 0.5;

/**
 * A normal for each corner of a list of triangles, shared across the faces that
 * meet there. Large faces count for more, so flat sides stay flat up to their
 * rounded corners.
 */
export function smoothNormals(vertices: number[]) {
  const corner = (index: number) =>
    new T.Vector3().fromArray(vertices, 3 * index);
  const faces = Array.from({ length: vertices.length / 9 }, (_, face) => {
    const [a, b, c] = [0, 1, 2].map((k) => corner(3 * face + k));
    return b.sub(a).cross(c.sub(a));
  });
  const key = (index: number) =>
    vertices
      .slice(3 * index, 3 * index + 3)
      .map((n) => Math.round(n * 1e6))
      .join();
  const around = new Map<string, T.Vector3[]>();
  const keys = Array.from({ length: vertices.length / 3 }, (_, i) => key(i));
  keys.forEach((at, index) => {
    const found = around.get(at);
    const face = faces[Math.floor(index / 3)];
    if (found) found.push(face);
    else around.set(at, [face]);
  });
  const normals = keys.flatMap((at, index) => {
    const own = faces[Math.floor(index / 3)];
    const sum = new T.Vector3();
    for (const face of around.get(at)!)
      if (face.angleTo(own) < CREASE) sum.add(face);
    return (sum.lengthSq() ? sum : own.clone()).normalize().toArray();
  });
  return new T.Float32BufferAttribute(normals, 3);
}
