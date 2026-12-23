import * as T from "three";
import { nacaSection } from "../../domain/naca";
import { PROPELLER } from "./equipmentLegend";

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
  group.add(new T.Mesh(blades(radius, pitch), glossy()), hub, rim);
  return group;
}
