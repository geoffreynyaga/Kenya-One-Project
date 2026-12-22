import { useEffect, useRef, useState, type ReactNode } from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Geometry } from "../model/designFields";
import { meshOf, outlinesOf, type Point } from "../model/mesh";
import { BOOM_MM, drawnSize, type Part } from "../model/equipment";
import { toText } from "../model/fields";
import { measuredModel, PROPELLER_NAME } from "./equipmentModels";

export type SceneView = "3D" | "Top" | "Side" | "Front" | "Detail";

type Props = {
  geometry: Geometry;
  /** Drawn behind as a dashed outline at the same scale. */
  parent?: Geometry;
  parts: Part[];
  /** A new object aims the camera again, even at the same view. */
  view: { name: SceneView };
  /** An opaque airframe, with its parts fixed in place. */
  solid?: boolean;
  shell?: boolean;
  dimensions: boolean;
  propellers: boolean;
  selected?: string;
  /** Written beside the selected part. */
  tag?: string;
  cg?: Point | null;
  onSelect?: (id: string) => void;
  /** Keeps the battery on its line along the body. */
  rail?: boolean;
  onMove?: (id: string, p: Point) => void;
  /** Shown where the browser cannot draw in 3D. */
  fallback: ReactNode;
};

/** Window width from which panels float over the drawing. */
const WIDE = 1024;
/** Space the floating panels take from each side of the drawing. */
const roomAround = (width: number) =>
  width < WIDE
    ? { left: 20, right: 20, top: 24, bottom: 24 }
    : { left: 290, right: 376, top: 48, bottom: 96 };

const DIRECTIONS: Record<SceneView, [number, number, number]> = {
  "3D": [-0.8, -1, 0.8],
  Detail: [-0.8, -1, 0.8],
  Top: [0.0001, 0, 1],
  Side: [0, -1, 0],
  Front: [-1, 0, 0],
};

/** Lines and labels laid over the drawing, kept at one size on screen. */
function createOverlay(host: HTMLDivElement) {
  const layer = document.createElement("div");
  layer.className = "pointer-events-none absolute inset-0";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "absolute inset-0 h-full w-full text-ink");
  const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
  line.setAttribute("stroke", "currentColor");
  line.setAttribute("fill", "none");
  svg.append(line);
  const label = (className: string) => {
    const element = document.createElement("div");
    element.className = `absolute whitespace-nowrap text-copy font-medium text-ink ${className}`;
    layer.append(element);
    return element;
  };
  layer.append(svg);
  const spans = [0, 1].map(() =>
    label("-translate-x-1/2 -translate-y-1/2 bg-studio-canvas px-1.5")
  );
  const tag = label(
    "studio-panel -translate-x-1/2 -translate-y-full px-2.5 py-1"
  );
  host.append(layer);
  const place = (element: HTMLElement, x: number, y: number, text: string) => {
    element.style.left = `${x}px`;
    element.style.top = `${y}px`;
    element.textContent = text;
    element.hidden = false;
  };
  return {
    layer,
    draw(
      measures: { from: T.Vector2; to: T.Vector2; text: string }[],
      pinned: { at: T.Vector2; text: string } | null
    ) {
      let path = "";
      spans.forEach((element, index) => {
        const measure = measures[index];
        // Seen end on, a measure has no length to label.
        if (!measure || measure.from.distanceTo(measure.to) < 60) {
          element.hidden = true;
          return;
        }
        const { from, to, text } = measure;
        const tick = to.clone().sub(from).normalize().multiplyScalar(6);
        for (const end of [from, to])
          path += `M${end.x - tick.y} ${end.y + tick.x}L${end.x + tick.y} ${end.y - tick.x}`;
        path += `M${from.x} ${from.y}L${to.x} ${to.y}`;
        place(element, (from.x + to.x) / 2, (from.y + to.y) / 2, text);
      });
      line.setAttribute("d", path);
      if (pinned) {
        place(tag, pinned.at.x, pinned.at.y - 10, pinned.text);
        const edge = tag.offsetWidth / 2 + 8;
        const x = T.MathUtils.clamp(
          pinned.at.x,
          edge,
          Math.max(edge, host.clientWidth - edge)
        );
        tag.style.left = `${x}px`;
      } else tag.hidden = true;
    },
  };
}

const FIELD_OF_VIEW = 30;
/** Half the height in view at one metre. */
const SLOPE = Math.tan((FIELD_OF_VIEW * Math.PI) / 360);

/** The black and white quartered ball used on drawings for a CG. */
function cgMarker() {
  const ball = new T.SphereGeometry(1, 32, 16).toNonIndexed();
  const at = ball.getAttribute("position");
  const colors: number[] = [];
  for (let i = 0; i < at.count; i += 3) {
    const middle = [0, 1, 2].map(
      (axis) =>
        at.getComponent(i, axis) +
        at.getComponent(i + 1, axis) +
        at.getComponent(i + 2, axis)
    );
    const shade = middle[0] * middle[1] * middle[2] > 0 ? 1 : 0;
    for (let n = 0; n < 9; n++) colors.push(shade);
  }
  ball.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const marker = new T.Mesh(
    ball,
    // Transparent so that it is drawn after the shell.
    new T.MeshBasicMaterial({
      vertexColors: true,
      depthTest: false,
      transparent: true,
    })
  );
  marker.renderOrder = 20;
  return marker;
}

function createScene(host: HTMLDivElement, props: Props) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  const canvas = renderer.domElement;
  host.appendChild(canvas);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(FIELD_OF_VIEW);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, canvas);
  const overlay = createOverlay(host);
  const fill = new T.HemisphereLight(0xffffff, 0xb9b4a8, 2.3);
  const sun = new T.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-3, -4, 7);
  scene.add(fill, sun);
  const shell = new T.Group(),
    gear = new T.Group(),
    booms = new T.Group();
  scene.add(shell, gear, booms);
  const halo = new T.Box3Helper(new T.Box3(), 0x14171a);
  const cg = cgMarker();
  scene.add(halo, cg);
  let current = props;
  let span = 1;
  let focus = new T.Vector3();
  let bounds = new T.Box3();
  let unit = 1;
  let measures: { from: T.Vector3; to: T.Vector3; text: string }[] = [];
  /** Lines beside the airframe, level with what they measure in this view. */
  function measure(view: SceneView) {
    const { min, max } = bounds;
    const gap = span * 0.06;
    const tips = current.geometry.wing?.stations.at(-1)?.x ?? 0;
    const at = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
    const below = min.z - gap;
    const across = {
      from: view === "Front" ? at(tips, min.y, below) : at(max.x + gap, min.y, 0),
      to: view === "Front" ? at(tips, max.y, below) : at(max.x + gap, max.y, 0),
      text: `Span ${toText(max.y - min.y, 3)} m`,
    };
    const along = {
      from: view === "Side" ? at(min.x, 0, below) : at(min.x, min.y - gap, 0),
      to: view === "Side" ? at(max.x, 0, below) : at(max.x, min.y - gap, 0),
      text: `Length ${toText(max.x - min.x, 3)} m`,
    };
    measures = [
      ...(view === "Side" ? [] : [across]),
      ...(view === "Front" ? [] : [along]),
    ];
  }
  const onScreen = (point: T.Vector3) => {
    const { x, y } = point.clone().project(camera);
    return new T.Vector2(
      ((x + 1) / 2) * host.clientWidth,
      ((1 - y) / 2) * host.clientHeight
    );
  };
  function draw() {
    renderer.render(scene, camera);
    const asset = current.selected && gear.getObjectByName(current.selected);
    let pinned: { at: T.Vector2; text: string } | null = null;
    if (asset && current.tag) {
      const { min, max } = new T.Box3().setFromObject(asset.children[0]);
      const top = new T.Vector3((min.x + max.x) / 2, (min.y + max.y) / 2, max.z);
      pinned = { at: onScreen(top), text: current.tag };
    }
    overlay.draw(
      current.dimensions
        ? measures.map(({ from, to, text }) => ({
            from: onScreen(from),
            to: onScreen(to),
            text,
          }))
        : [],
      pinned
    );
  }
  controls.addEventListener("change", draw);
  function resize() {
    const width = host.clientWidth,
      height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    const { left, right, top, bottom } = roomAround(width);
    camera.setViewOffset(
      width,
      height,
      (right - left) / 2,
      (bottom - top) / 2,
      width,
      height
    );
    aim(current.view.name);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  /** Fits the aircraft, or the selected part, between the panels. */
  function aim(view: SceneView) {
    measure(view);
    const chosen =
      view === "Detail" && current.selected
        ? gear.getObjectByName(current.selected)
        : undefined;
    const target = (chosen?.position ?? focus).clone();
    const direction = new T.Vector3(...DIRECTIONS[view]).normalize();
    const corners: T.Vector3[] = [];
    if (chosen) {
      const { min, max } = new T.Box3().setFromObject(chosen.children[0]);
      for (const x of [min.x, max.x])
        for (const y of [min.y, max.y])
          for (const z of [min.z, max.z]) corners.push(new T.Vector3(x, y, z));
    } else {
      const at = shell.children[0].userData.corners as T.Vector3[];
      corners.push(...at);
      if (current.dimensions)
        corners.push(...measures.flatMap(({ from, to }) => [from, to]));
    }
    const { clientWidth: width, clientHeight: height } = host;
    const { left, right, top, bottom } = roomAround(width);
    const share = chosen ? 0.4 : 1;
    const high = SLOPE * share * (1 - (top + bottom) / height);
    const wide = SLOPE * share * camera.aspect * (1 - (left + right) / width);
    camera.position.copy(target).add(direction);
    camera.lookAt(target);
    const turn = camera.quaternion.clone();
    const back = turn.clone().invert();
    let distance = span;
    // Perspective shifts the middle of the outline, so centre it step by step.
    for (let pass = 0; pass < 8; pass++) {
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
      const seen = corners.map((corner) =>
        corner.clone().sub(target).applyQuaternion(back)
      );
      distance = Math.max(
        ...seen.map(
          ({ x, y, z }) => z + Math.max(Math.abs(y) / high, Math.abs(x) / wide)
        )
      );
      for (const { x, y, z } of seen) {
        const depth = distance - z;
        x0 = Math.min(x0, x / depth);
        x1 = Math.max(x1, x / depth);
        y0 = Math.min(y0, y / depth);
        y1 = Math.max(y1, y / depth);
      }
      if (pass < 7)
        target.add(
          new T.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 0)
            .multiplyScalar(distance)
            .applyQuaternion(turn)
        );
    }
    camera.position.copy(target).addScaledVector(direction, distance);
    controls.target.copy(target);
    controls.minDistance = span * 0.02;
    controls.maxDistance = span * 8;
    camera.near = span * 0.002;
    camera.far = span * 12;
    camera.updateProjectionMatrix();
    controls.update();
    draw();
  }
  function dispose(obj: T.Object3D) {
    obj.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Line) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    obj.clear();
  }
  /** A tube under each pair of lift motors, from the front one to the rear. */
  function layBooms() {
    dispose(booms);
    const lifts = current.parts.filter(({ kind }) => kind === "lift");
    for (let i = 0; i + 1 < lifts.length; i += 2) {
      const [from, to] = lifts.slice(i, i + 2).map((part) => {
        const drop = ((drawnSize(part)?.[2] ?? 0) + BOOM_MM) / 2000;
        const at = gear.getObjectByName(part.id)!.position.clone();
        return at.setZ(at.z - drop);
      });
      const along = to.clone().sub(from);
      const tube = new T.Mesh(
        new T.CylinderGeometry(
          BOOM_MM / 2000,
          BOOM_MM / 2000,
          along.length(),
          20
        ),
        new T.MeshStandardMaterial({ color: 0x3a4148, roughness: 0.6 })
      );
      tube.position.copy(from).addScaledVector(along, 0.5);
      tube.quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        along.normalize()
      );
      booms.add(tube);
    }
  }
  function update(next: Props, initial = false) {
    const aimed = current.view !== next.view;
    if (
      initial ||
      current.geometry !== next.geometry ||
      current.parent !== next.parent
    ) {
      dispose(shell);
      const vertices: number[] = [];
      for (const face of meshOf(next.geometry, next.geometry.thickness!)) {
        for (let i = 1; i < face.length - 1; i++)
          vertices.push(...face[0], ...face[i], ...face[i + 1]);
      }
      const flat = new T.BufferGeometry();
      flat.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
      const surface = toCreasedNormals(flat, 0.5);
      const skin = new T.Mesh(
        surface,
        new T.MeshStandardMaterial({
          color: next.solid ? 0xd3d6d5 : 0x9fb2ba,
          roughness: 0.75,
          transparent: !next.solid,
          opacity: next.solid ? 1 : 0.28,
          side: T.DoubleSide,
          depthWrite: !!next.solid,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        })
      );
      skin.add(
        new T.LineSegments(
          new T.EdgesGeometry(surface, 24),
          new T.LineBasicMaterial({
            color: next.solid ? 0x7d858a : 0x6f838c,
            transparent: true,
            opacity: 0.8,
          })
        )
      );
      const seen = new Set<string>();
      skin.userData.corners = [];
      for (let i = 0; i < vertices.length; i += 3) {
        const at = vertices.slice(i, i + 3);
        const key = at.map((value) => value.toFixed(4)).join();
        if (seen.has(key)) continue;
        seen.add(key);
        skin.userData.corners.push(new T.Vector3(...at));
      }
      shell.add(skin);
      bounds = new T.Box3().setFromObject(shell);
      focus = bounds.getCenter(new T.Vector3());
      span = Math.max(...bounds.getSize(new T.Vector3()).toArray());
      unit = span * 0.018;
      if (next.parent?.wing)
        for (const path of outlinesOf(next.parent)) {
          const ghost = new T.LineLoop(
            new T.BufferGeometry().setFromPoints(
              path.map((p) => new T.Vector3(...p))
            ),
            new T.LineDashedMaterial({
              color: 0x5a6068,
              dashSize: span / 90,
              gapSize: span / 130,
            })
          );
          ghost.computeLineDistances();
          shell.add(ghost);
        }
    }
    current = next;
    const shapeOf = (part: Part) =>
      JSON.stringify([
        part.kind,
        part.sizeMm,
        part.estimate,
        part.propDiameterMm,
        part.propPitchMm,
        unit,
      ]);
    for (const child of [...gear.children]) {
      const part = next.parts.find((p) => p.id === child.name);
      if (!part || child.userData.shape !== shapeOf(part)) {
        gear.remove(child);
        dispose(child);
      }
    }
    for (const part of next.parts) {
      let asset = gear.getObjectByName(part.id);
      if (!asset) {
        asset = measuredModel(part, unit);
        asset.name = part.id;
        asset.userData.shape = shapeOf(part);
        gear.add(asset);
      }
      asset.position.set(...part.point);
      asset.updateMatrixWorld(true);
      const blades = asset.getObjectByName(PROPELLER_NAME);
      if (blades) blades.visible = next.propellers;
      if (part.id === next.selected)
        halo.box.setFromObject(asset.children[0]).expandByScalar(unit * 0.12);
    }
    layBooms();
    halo.visible = !!next.selected;
    shell.children[0].visible = next.solid || next.shell !== false;
    cg.visible = !!next.cg;
    if (next.cg) {
      cg.position.set(...next.cg);
      cg.scale.setScalar(unit * 0.55);
    }
    if (initial) resize();
    else if (aimed) aim(next.view.name);
    else {
      measure(next.view.name);
      draw();
    }
  }
  update(props, true);
  const ray = new T.Raycaster(),
    plane = new T.Plane(),
    offset = new T.Vector3();
  // Lines otherwise catch the pointer from a metre away.
  ray.params.Line.threshold = 0;
  let drag: T.Object3D | undefined;
  let moved = false;
  const cast = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height
      ),
      camera
    );
  };
  function down(e: PointerEvent) {
    if (e.button !== 0 || current.solid) return;
    cast(e);
    let hit = ray.intersectObject(gear, true)[0]?.object;
    if (!hit) return;
    while (hit.parent && hit.parent !== gear) hit = hit.parent;
    // The plane must face the camera, or a small drag moves the part metres.
    const facing = camera.getWorldDirection(new T.Vector3());
    const normal = new T.Vector3(0, 0, 1);
    if (Math.abs(facing.z) < 0.15)
      if (Math.abs(facing.x) > Math.abs(facing.y)) normal.set(1, 0, 0);
      else normal.set(0, 1, 0);
    plane.setFromNormalAndCoplanarPoint(normal, hit.position);
    if (!ray.ray.intersectPlane(plane, offset)) return;
    offset.sub(hit.position);
    e.stopImmediatePropagation();
    canvas.setPointerCapture(e.pointerId);
    moved = false;
    drag = hit;
    current.onSelect?.(hit.name);
  }
  function move(e: PointerEvent) {
    if (!drag) return;
    cast(e);
    const point = ray.ray.intersectPlane(plane, new T.Vector3());
    if (point) {
      moved = true;
      point.sub(offset);
      if (current.rail && drag.name === "battery") drag.position.x = point.x;
      else drag.position.copy(point);
      drag.updateMatrixWorld(true);
      layBooms();
      halo.box.setFromObject(drag.children[0]).expandByScalar(unit * 0.12);
      draw();
    }
  }
  function up(e: PointerEvent) {
    if (!drag) return;
    const asset = drag;
    drag = undefined;
    if (moved && e.type === "pointerup")
      current.onMove?.(asset.name, asset.position.toArray() as Point);
    else update(current);
  }
  canvas.addEventListener("pointerdown", down, true);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  return {
    update,
    close: () => {
      observer.disconnect();
      controls.dispose();
      dispose(scene);
      renderer.dispose();
      canvas.remove();
      overlay.layer.remove();
    },
  };
}

/** The aircraft at true scale, filling the window behind the panels. */
export default function AircraftScene(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<ReturnType<typeof createScene> | null>(null);
  const [failed, fail] = useState(false);
  useEffect(() => {
    if (!host.current || failed) return;
    if (instance.current) {
      instance.current.update(props);
      return;
    }
    try {
      instance.current = createScene(host.current, props);
    } catch {
      queueMicrotask(() => fail(true));
    }
  }, [failed, props]);
  useEffect(
    () => () => {
      instance.current?.close();
      instance.current = null;
    },
    []
  );
  if (failed) return props.fallback;
  return (
    <div
      ref={host}
      className="absolute inset-0 cursor-grab touch-none overflow-hidden active:cursor-grabbing"
    />
  );
}
