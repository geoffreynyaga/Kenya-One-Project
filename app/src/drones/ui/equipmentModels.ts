import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Kind, Part } from "../model/equipment";

// Detail in local units. measuredModel maps it to the mounting envelope.
export function model(kind: Kind, blades = true) {
  const group = new T.Group();
  const graphite = 0x202832,
    gold = 0xeab85c,
    silver = 0xb6c5ce;
  function place(
    shape: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    metal = 0.25
  ) {
    const mesh = new T.Mesh(
      shape,
      new T.MeshStandardMaterial({ color, metalness: metal, roughness: 0.38 })
    );
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  const box = (
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    color: number
  ) =>
    place(
      new RoundedBoxGeometry(a, b, c, 1, Math.min(a, b, c) * 0.12),
      color,
      x,
      y,
      z
    );
  const barrel = (x: number, r: number, d: number, color: number) => {
    const part = place(
      new T.CylinderGeometry(r, r, d, 32),
      color,
      x,
      0,
      0,
      0.48
    );
    part.rotation.z = Math.PI / 2;
    return part;
  };
  function wire(y: number, color: number) {
    const curve = new T.CatmullRomCurve3([
      new T.Vector3(0.36, y, 0),
      new T.Vector3(0.6, y, 0.12),
      new T.Vector3(0.78, y, 0.09),
      new T.Vector3(0.94, y, 0),
    ]);
    place(new T.TubeGeometry(curve, 12, 0.025, 6, false), color, 0, 0, 0);
  }
  if (kind === "battery") {
    for (let i = 0; i < 6; i++)
      box(0, 0, (i - 2.5) * 0.12, 1.8, 0.83, 0.118, 0x648197);
    for (const x of [-0.58, 0.58]) box(x, 0, 0, 0.18, 0.87, 0.77, graphite);
    box(0, 0, 0.375, 0.85, 0.64, 0.03, 0xfbd061);
    for (const x of [-0.28, -0.19, -0.1])
      box(x, 0, 0.397, 0.035, 0.45, 0.012, graphite);
    box(0.19, 0, 0.397, 0.22, 0.36, 0.012, graphite);
    box(0.99, 0, 0, 0.21, 0.25, 0.16, gold);
  } else if (kind === "motor") {
    barrel(0, 0.51, 0.84, graphite);
    barrel(-0.22, 0.52, 0.14, 0xe57834);
    barrel(0.32, 0.53, 0.12, silver);
    barrel(-0.48, 0.4, 0.15, silver);
    barrel(-0.67, 0.1, 0.4, graphite);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const winding = box(
        -0.56,
        0.3 * Math.sin(a),
        0.3 * Math.cos(a),
        0.04,
        0.085,
        0.17,
        0xb45b28
      );
      winding.rotation.x = -a;
    }
    if (blades)
      for (const side of [-1, 1]) {
        const blade = place(
          new T.SphereGeometry(1, 16, 8),
          0x435468,
          -0.75,
          side * 0.99,
          0
        );
        blade.scale.set(0.048, 1.02, 0.145);
        blade.rotation.y = 0.38;
      }
  } else if (kind === "camera") {
    box(0.06, 0, 0, 0.82, 1, 0.85, graphite);
    barrel(-0.43, 0.38, 0.36, silver);
    barrel(-0.57, 0.33, 0.32, graphite);
    barrel(-0.74, 0.26, 0.05, 0x2a8cc9);
    box(0.05, 0, 0.51, 0.55, 0.52, 0.2, silver);
  } else if (kind === "cargo") {
    box(0, 0, 0, 1.3, 1, 0.85, 0xd59651);
    box(0, 0, 0, 0.16, 1.02, 0.87, 0xf8de9c);
    box(0, 0, 0, 1.32, 0.12, 0.87, 0xf8de9c);
  } else if (kind === "structure") {
    place(new T.OctahedronGeometry(0.46), 0xffda6e, 0, 0, 0);
  } else if (kind === "servo") {
    box(0, 0, 0, 0.8, 0.4, 0.63, 0x345db2);
    box(0, 0, 0.38, 1.15, 0.11, 0.09, silver);
  } else {
    box(0, 0, 0, 1, 0.76, 0.14, kind === "esc" ? graphite : 0x177461);
    if (kind === "esc") {
      for (let i = 0; i < 7; i++)
        box((i - 3) * 0.115, 0, 0.14, 0.055, 0.68, 0.2, silver);
    } else {
      box(-0.09, 0, 0.14, 0.42, 0.4, 0.14, graphite);
      for (let i = 0; i < 6; i++) {
        box(-0.36 + i * 0.14, -0.31, 0.11, 0.065, 0.08, 0.08, gold);
        box(-0.36 + i * 0.14, 0.31, 0.15, 0.075, 0.08, 0.18, silver);
      }
      box(0.31, 0.05, 0.13, 0.17, 0.22, 0.12, 0xf5d45a);
    }
    wire(-0.08, 0xe44f32);
    wire(0.06, graphite);
    if (kind === "receiver") box(0.3, 0, 0.15, 0.065, 1.54, 0.055, graphite);
  }
  return group;
}

// Anchor the centre of the measured envelope, including off-centre connectors.
// Unmeasured components retain their symbolic appearance and are omitted in CAD.
export function measuredModel(part: Part, symbolScale: number) {
  const asset = new T.Group();
  const detail = model(part.kind, !part.sizeMm);
  asset.add(detail);
  if (!part.sizeMm) {
    detail.scale.setScalar(symbolScale);
    return asset;
  }
  const bounds = new T.Box3().setFromObject(detail, true);
  const centre = bounds.getCenter(new T.Vector3());
  detail.scale
    .set(...part.sizeMm)
    .multiplyScalar(0.001)
    .divide(bounds.getSize(new T.Vector3()));
  detail.position.copy(centre).multiply(detail.scale).negate();
  if (part.propDiameterMm) {
    const radius = part.propDiameterMm / 2000;
    const disc = new T.Mesh(
      new T.RingGeometry(radius * 0.985, radius, 64),
      new T.MeshBasicMaterial({ color: 0xffc277, side: T.DoubleSide })
    );
    disc.rotation.y = Math.PI / 2;
    disc.position.x = -part.sizeMm[0] / 2000;
    asset.add(disc);
    const blade = new T.Mesh(
      new T.SphereGeometry(1, 24, 8),
      new T.MeshStandardMaterial({ color: 0x7e929b })
    );
    blade.scale.set(radius * 0.018, radius, radius * 0.057);
    blade.position.x = disc.position.x;
    asset.add(blade);
  }
  return asset;
}
