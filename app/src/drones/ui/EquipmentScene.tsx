import { useEffect, useRef, useState, type ReactNode } from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Geometry } from "../model/designFields";
import { meshOf, outlinesOf, type Point } from "../model/mesh";
import type { Part } from "../model/equipment";
import { measuredModel } from "./equipmentModels";

type Props = {
  geometry: Geometry;
  parts: Part[];
  selected: string;
  cg: Point | null;
  onSelect: (id: string) => void;
  rail: boolean;
  legend: ReactNode;
  onMove: (id: string, p: Point) => void;
};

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
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  const canvas = renderer.domElement;
  host.appendChild(canvas);
  const scene = new T.Scene();
  scene.background = new T.Color(0x112331);
  const camera = new T.PerspectiveCamera(FIELD_OF_VIEW);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, canvas);
  const draw = () => renderer.render(scene, camera);
  controls.addEventListener("change", draw);
  const fill = new T.HemisphereLight(0xffffff, 0xbdd5ec, 2.1);
  const sun = new T.DirectionalLight(0xfff3db, 2.5);
  sun.position.set(-3, -4, 7);
  scene.add(fill, sun);
  const shell = new T.Group(),
    gear = new T.Group();
  scene.add(shell, gear);
  const halo = new T.Box3Helper(new T.Box3(), 0xffffff);
  const cg = cgMarker();
  scene.add(halo, cg);
  let current = props;
  let span = 1;
  let focus = new T.Vector3();
  let unit = 1;
  function resize() {
    const width = host.clientWidth,
      height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  function aim(view: string) {
    const chosen = gear.getObjectByName(current.selected);
    const target = view === "Detail" && chosen ? chosen.position : focus;
    const direction = new T.Vector3(-0.8, -1, 0.8);
    if (view === "Top") direction.set(0.0001, 0, 1);
    if (view === "Side") direction.set(0, -1, 0);
    direction.normalize();
    const detail = view === "Detail" && chosen;
    const corners: T.Vector3[] = [];
    if (detail) {
      const { min, max } = new T.Box3().setFromObject(chosen.children[0]);
      for (const x of [min.x, max.x])
        for (const y of [min.y, max.y])
          for (const z of [min.z, max.z]) corners.push(new T.Vector3(x, y, z));
    } else {
      const skin = (shell.children[0] as T.Mesh).geometry;
      const at = skin.getAttribute("position");
      for (let i = 0; i < at.count; i++)
        corners.push(new T.Vector3().fromBufferAttribute(at, i));
    }
    camera.position.copy(target).add(direction);
    camera.lookAt(target);
    const turn = camera.quaternion.clone().invert();
    const room = detail ? 0.5 : 0.9;
    // Far enough back for each corner to fit both the height and the width.
    let distance = 0;
    for (const corner of corners) {
      corner.sub(target).applyQuaternion(turn);
      const across = Math.max(
        Math.abs(corner.y),
        Math.abs(corner.x) / camera.aspect
      );
      distance = Math.max(distance, corner.z + across / (SLOPE * room));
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
  function update(next: Props, initial = false) {
    if (initial || current.geometry !== next.geometry) {
      dispose(shell);
      const vertices: number[] = [];
      for (const face of meshOf(next.geometry, next.geometry.thickness!)) {
        for (let i = 1; i < face.length - 1; i++)
          vertices.push(...face[0], ...face[i], ...face[i + 1]);
      }
      const surface = new T.BufferGeometry();
      surface.setAttribute(
        "position",
        new T.Float32BufferAttribute(vertices, 3)
      );
      surface.computeVertexNormals();
      const skin = new T.Mesh(
        surface,
        new T.MeshPhongMaterial({
          color: 0x9dddf6,
          transparent: true,
          opacity: 0.28,
          side: T.DoubleSide,
          depthWrite: false,
          shininess: 65,
        })
      );
      shell.add(skin);
      for (const path of outlinesOf(next.geometry)) {
        shell.add(
          new T.LineLoop(
            new T.BufferGeometry().setFromPoints(
              path.map((p) => new T.Vector3(...p))
            ),
            new T.LineBasicMaterial({
              color: 0xb9ebfa,
              transparent: true,
              opacity: 0.9,
            })
          )
        );
      }
      shell.add(
        new T.LineSegments(
          new T.EdgesGeometry(surface, 13),
          new T.LineBasicMaterial({
            color: 0x90cade,
            transparent: true,
            opacity: 0.4,
          })
        )
      );
      const bounds = new T.Box3().setFromObject(shell);
      focus = bounds.getCenter(new T.Vector3());
      span = Math.max(...bounds.getSize(new T.Vector3()).toArray());
      unit = span * 0.018;
      resize();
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
      if (part.id === next.selected)
        halo.box.setFromObject(asset.children[0]).expandByScalar(unit * 0.12);
    }
    cg.visible = !!next.cg;
    if (next.cg) {
      cg.position.set(...next.cg);
      cg.scale.setScalar(unit * 0.55);
    }
    if (initial) aim("Orbit");
    draw();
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
    if (e.button !== 0) return;
    cast(e);
    let hit = ray.intersectObject(gear, true)[0]?.object;
    if (!hit) return;
    while (hit.parent && hit.parent !== gear) hit = hit.parent;
    const normal =
      Math.abs(camera.getWorldDirection(new T.Vector3()).z) < 0.15
        ? new T.Vector3(0, 1, 0)
        : new T.Vector3(0, 0, 1);
    plane.setFromNormalAndCoplanarPoint(normal, hit.position);
    if (!ray.ray.intersectPlane(plane, offset)) return;
    offset.sub(hit.position);
    e.stopImmediatePropagation();
    canvas.setPointerCapture(e.pointerId);
    moved = false;
    drag = hit;
    current.onSelect(hit.name);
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
      halo.box.setFromObject(drag.children[0]).expandByScalar(unit * 0.12);
      draw();
    }
  }
  function up(e: PointerEvent) {
    if (!drag) return;
    const asset = drag;
    drag = undefined;
    if (moved && e.type === "pointerup")
      current.onMove(asset.name, asset.position.toArray() as Point);
    else update(current);
  }
  canvas.addEventListener("pointerdown", down, true);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  return {
    update,
    aim,
    opacity: (value: number) => {
      const skin = shell.children[0] as T.Mesh<
        T.BufferGeometry,
        T.MeshPhongMaterial
      >;
      skin.material.opacity = value;
      draw();
    },
    close: () => {
      observer.disconnect();
      controls.dispose();
      dispose(scene);
      renderer.dispose();
      canvas.remove();
    },
  };
}

export default function EquipmentScene(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<ReturnType<typeof createScene> | null>(null);
  const [failed, fail] = useState(false);
  const [opacity, setOpacity] = useState(0.28);
  useEffect(() => {
    if (!host.current || instance.current || failed) return;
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
  useEffect(() => {
    instance.current?.update(props);
    instance.current?.opacity(opacity);
  }, [props, opacity]);
  if (failed)
    return (
      <div className="overflow-hidden rounded-md bg-[#112331] text-white">
        <p className="m-0 px-4 py-3 text-body">
          3D rendering is unavailable. You can still edit component positions
          below.
        </p>
        {props.legend}
      </div>
    );
  return (
    <div className="overflow-hidden rounded-md bg-[#112331] text-white">
      <div className="flex flex-wrap items-center gap-4 px-4 pt-3 text-body">
        {["Orbit", "Top", "Side", "Detail"].map((view) => (
          <button
            type="button"
            className="hover:underline"
            key={view}
            onClick={() => instance.current?.aim(view)}
          >
            {view}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2">
          Shell
          <input
            type="range"
            min="0"
            max=".75"
            step=".01"
            value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
          />
        </label>
      </div>
      <div
        ref={host}
        className="h-[min(54vh,600px)] min-h-64 cursor-grab overflow-hidden"
      />
      {props.legend}
    </div>
  );
}
