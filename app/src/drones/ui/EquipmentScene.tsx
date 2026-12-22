import { useEffect, useRef, useState } from "react";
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
  onMove: (id: string, p: Point) => void;
};

function createScene(host: HTMLDivElement, props: Props) {
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  const canvas = renderer.domElement;
  host.appendChild(canvas);
  const scene = new T.Scene();
  scene.background = new T.Color(0x112331);
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.001, 1000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, canvas);
  controls.minZoom = 0.3;
  controls.maxZoom = 50;
  const draw = () => renderer.render(scene, camera);
  controls.addEventListener("change", draw);
  const fill = new T.HemisphereLight(0xffffff, 0xbdd5ec, 2.1);
  const sun = new T.DirectionalLight(0xfff3db, 2.5);
  sun.position.set(-3, -4, 7);
  scene.add(fill, sun);
  const shell = new T.Group(),
    gear = new T.Group();
  scene.add(shell, gear);
  const halo = new T.Box3Helper(new T.Box3(), 0xffb863);
  const cg = new T.Mesh(
    new T.SphereGeometry(1, 24, 16),
    new T.MeshBasicMaterial({ color: 0xff4579, depthTest: false })
  );
  cg.renderOrder = 20;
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
    const h = span * 0.57 * Math.max(0.64, height / width);
    camera.left = (-h * width) / height;
    camera.right = -camera.left;
    camera.top = h;
    camera.bottom = -h;
    camera.updateProjectionMatrix();
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  function aim(view: string) {
    const chosen = gear.getObjectByName(current.selected);
    const target = view === "Detail" && chosen ? chosen.position : focus;
    const direction = new T.Vector3(-0.8, -1, 0.8);
    if (view === "Top") direction.set(0, -0.0001, 1);
    if (view === "Side") direction.set(0, -1, 0);
    camera.position.copy(target).addScaledVector(direction, span * 2);
    controls.target.copy(target);
    const size = chosen
      ? new T.Box3().setFromObject(chosen).getSize(new T.Vector3()).length()
      : unit;
    camera.zoom =
      view === "Detail" ? Math.min(controls.maxZoom, span / (size * 3)) : 1;
    camera.far = span * 15 + 1;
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
          opacity: 0.16,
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
              opacity: 0.72,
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
            opacity: 0.23,
          })
        )
      );
      const bounds = new T.Box3().setFromObject(shell);
      focus = bounds.getCenter(new T.Vector3());
      span = Math.max(...bounds.getSize(new T.Vector3()).toArray());
      unit = Math.min(
        span * 0.042,
        (next.geometry.body?.width ??
          next.geometry.wing!.stations[0].chord * 0.25) * 0.65
      );
      resize();
    }
    current = next;
    for (const child of [...gear.children]) {
      const part = next.parts.find((p) => p.id === child.name);
      if (
        !part ||
        child.userData.shape !==
          JSON.stringify([part.kind, part.sizeMm, part.propDiameterMm, unit])
      ) {
        gear.remove(child);
        dispose(child);
      }
    }
    for (const part of next.parts) {
      let asset = gear.getObjectByName(part.id);
      if (!asset) {
        const factor: Partial<Record<typeof part.kind, number>> = {
          esc: 0.5,
          receiver: 0.42,
          servo: 0.4,
          systems: 0.5,
          computer: 0.7,
          structure: 0.45,
        };
        asset = measuredModel(part, unit * (factor[part.kind] ?? 1));
        asset.name = part.id;
        asset.userData.shape = JSON.stringify([
          part.kind,
          part.sizeMm,
          part.propDiameterMm,
          unit,
        ]);
        gear.add(asset);
      }
      asset.position.set(...part.point);
      if (part.id === next.selected) halo.box.setFromObject(asset);
    }
    cg.visible = !!next.cg;
    if (next.cg) {
      cg.position.set(...next.cg);
      cg.scale.setScalar(unit * 0.24);
    }
    if (initial) aim("Orbit");
    draw();
  }
  update(props, true);
  const ray = new T.Raycaster(),
    plane = new T.Plane(),
    offset = new T.Vector3();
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
      halo.box.setFromObject(drag);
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
  const [opacity, setOpacity] = useState(0.16);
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
      <p>
        3D rendering is unavailable. You can still edit component positions
        below.
      </p>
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
        className="h-[min(48vh,520px)] min-h-64 cursor-grab overflow-hidden"
      />
    </div>
  );
}
