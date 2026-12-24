import * as T from "three";

export { createFloor, glassSkin, patternMetres, solidSkin, studioLight } from "../../components/scene/studio";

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
