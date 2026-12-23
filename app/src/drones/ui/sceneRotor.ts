import * as T from "three";
import { nacaSection } from "../../domain/naca";
import { washRadius, washSpeed } from "../model/hover";
import { LEGEND, PROPELLER } from "./equipmentLegend";

export const BLADES_NAME = "blades";
export const BLUR_NAME = "blur";

const { upperX, upperY, lowerX, lowerY } = nacaSection("4412").coordinates;
/** Points down the back of the section and along its underside. */
const SECTION = (() => {
  const steps = 10;
  const pick = (values: number[]) =>
    Array.from(
      { length: steps + 1 },
      (_, i) => values[Math.round((i * (values.length - 1)) / steps)]
    );
  const [ux, uy, lx, ly] = [upperX, upperY, lowerX, lowerY].map(pick);
  return [
    ...ux.map((x, i) => [x, uy[i]]),
    ...lx
      .map((x, i) => [x, ly[i]])
      .slice(1, -1)
      .reverse(),
  ];
})();

const STATIONS = 26;

/** Two blades about X, each cut from an airfoil and twisted to one pitch. */
function blades(radius: number, pitch: number) {
  const points: number[] = [];
  const faces: number[] = [];
  const around = SECTION.length;
  for (const side of [1, -1]) {
    const first = points.length / 3;
    for (let i = 0; i <= STATIONS; i++) {
      const at = 0.07 + 0.93 * (1 - (1 - i / STATIONS) ** 1.6);
      const chord =
        radius *
        0.24 *
        Math.sqrt(Math.max(1e-5, 1 - at ** 6)) *
        (0.45 + at * (1 - at) * 2.4);
      const angle = Math.atan(pitch / (2 * Math.PI * at * radius));
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      const thick = 1.7 - 0.95 * at;
      for (const [along, out] of SECTION) {
        const [e, t] = [(0.4 - along) * chord, out * thick * chord];
        points.push(
          -e * sin - t * cos,
          side * at * radius,
          side * (e * cos - t * sin)
        );
      }
    }
    for (let i = 0; i < STATIONS; i++)
      for (let j = 0; j < around; j++) {
        const next = (j + 1) % around;
        const [a, b, c, d] = [
          first + i * around + j,
          first + i * around + next,
          first + (i + 1) * around + next,
          first + (i + 1) * around + j,
        ];
        faces.push(a, b, c, a, c, d);
      }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  return shape;
}

/** The faint trail each blade leaves on the disc while it turns. */
const blur = (radius: number) => {
  const mesh = new T.Mesh(
    new T.RingGeometry(radius * 0.08, radius, 96),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: {
        tint: { value: new T.Color(PROPELLER.color) },
        radius: { value: radius },
      },
      vertexShader: `
        varying vec2 vAt;
        void main() {
          vAt = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 tint;
        uniform float radius;
        varying vec2 vAt;
        void main() {
          float behind = fract(atan(vAt.x, vAt.y) / 3.14159265 + 1.0);
          float out_ = length(vAt) / radius;
          float trail = pow(1.0 - behind, 3.0) * 0.5;
          float rim = smoothstep(0.975, 0.99, out_) * 0.35;
          gl_FragColor = vec4(tint, 0.05 + trail * (0.4 + 0.6 * out_) + rim);
          #include <colorspace_fragment>
        }`,
    })
  );
  mesh.rotation.y = Math.PI / 2;
  mesh.name = BLUR_NAME;
  mesh.visible = false;
  mesh.raycast = () => {};
  return mesh;
};

/** A propeller about X at true size, with its disc outlined. */
export function propeller(diameter: number, pitch: number, flat: boolean) {
  const group = new T.Group();
  const radius = diameter / 2;
  const { color } = PROPELLER;
  const glossy = () =>
    new T.MeshPhysicalMaterial({
      color,
      roughness: 0.4,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      side: T.DoubleSide,
    });
  const turning = new T.Group();
  turning.name = BLADES_NAME;
  const hub = new T.Mesh(
    flat
      ? new T.CylinderGeometry(
          radius * 0.075,
          radius * 0.075,
          radius * 0.06,
          32
        )
      : new T.SphereGeometry(
          radius * 0.1,
          32,
          16,
          0,
          Math.PI * 2,
          0,
          Math.PI / 2
        ),
    glossy()
  );
  hub.rotation.z = Math.PI / 2;
  if (!flat) hub.scale.y = 1.7;
  turning.add(new T.Mesh(blades(radius, pitch), glossy()), hub, blur(radius));
  const rim = new T.Mesh(
    new T.RingGeometry(radius * 0.99, radius, 96),
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.45,
      side: T.DoubleSide,
      depthWrite: false,
    })
  );
  rim.rotation.y = Math.PI / 2;
  rim.raycast = () => {};
  group.add(turning, rim);
  return group;
}

/** How far below the rotor the moving air is drawn, in rotor radii. */
export const WASH_RADII = 5;
const WASH_CUTS = 48;

/**
 * The column of air a hovering rotor pushes down, with its top at the origin.
 * Bands move with the air, so they spread apart where it speeds up.
 */
export function wash(radius: number) {
  const profile: T.Vector2[] = [];
  const reached: number[] = [];
  let time = 0;
  for (let i = 0; i <= WASH_CUTS; i++) {
    const down = (i / WASH_CUTS) * WASH_RADII;
    if (i) time += WASH_RADII / WASH_CUTS / washSpeed(down);
    profile.push(new T.Vector2(radius * washRadius(down), -down * radius));
    reached.push(time);
  }
  const shape = new T.LatheGeometry(profile, 72);
  const times: number[] = [];
  for (let i = 0; i < shape.getAttribute("position").count; i++)
    times.push(reached[i % (WASH_CUTS + 1)]);
  shape.setAttribute("reached", new T.Float32BufferAttribute(times, 1));
  shape.rotateX(Math.PI / 2);
  const mesh = new T.Mesh(
    shape,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: {
        tint: { value: new T.Color(LEGEND.lift.color) },
        time: { value: 0 },
        end: { value: time },
      },
      vertexShader: `
        attribute float reached;
        varying float vReached;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vec4 at = modelViewMatrix * vec4(position, 1.0);
          vReached = reached;
          vNormal = normalMatrix * normal;
          vView = -at.xyz;
          gl_Position = projectionMatrix * at;
        }`,
      fragmentShader: `
        uniform vec3 tint;
        uniform float time;
        uniform float end;
        varying float vReached;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          float facing = abs(dot(normalize(vNormal), normalize(vView)));
          float edge = pow(1.0 - facing, 2.0);
          float band = pow(0.5 + 0.5 * cos(6.2831853 * (vReached * 2.2 - time)), 6.0);
          float fade = 1.0 - smoothstep(0.35, 1.0, vReached / end);
          gl_FragColor = vec4(tint, (0.05 + 0.4 * edge + 0.3 * band) * fade);
          #include <colorspace_fragment>
        }`,
    })
  );
  mesh.raycast = () => {};
  mesh.renderOrder = 4;
  return mesh;
}
