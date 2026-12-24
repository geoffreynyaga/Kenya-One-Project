import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createFloor, studioLight } from "../../components/scene/studio";
import { Cabin } from "./Cabin";
import { buildAircraft, disposeTree } from "./meshes";
import { propExclusionGuides, type Point } from "./model";
import type { ViewportProps } from "./types";

const world = ([x, y, z]: Point) => new T.Vector3(x, -z, y);
function overlayMarks(
  props: ViewportProps,
  model: T.Group,
  camera: T.Camera,
  canvas: HTMLCanvasElement
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (!model.children.length) return;
  const pixels = (point: Point) => {
    const v = world(point).project(camera);
    return new T.Vector2(((1 + v.x) * w) / 2, ((1 - v.y) * h) / 2);
  };
  const { scene, view, selected } = props;
  if (view.dimensions) {
    const limits: T.Vector2[] = [];
    model.children.forEach((child) => {
      if (!child.name) return;
      const box = new T.Box3().setFromObject(child);
      if (box.isEmpty()) return;
      for (const x of [box.min.x, box.max.x])
        for (const y of [box.min.y, box.max.y])
          for (const z of [box.min.z, box.max.z])
            limits.push(pixels([x, z, -y]));
    });
    const rule = (a: Point, b: Point, label: string, offset: number) => {
      const p = pixels(a),
        q = pixels(b);
      const dir = q.clone().sub(p);
      if (dir.length() < 92) return;
      dir.normalize();
      const normal = new T.Vector2(-dir.y, dir.x);
      const mid = p.clone().lerp(q, 0.5);
      const sign =
        normal.dot(mid.clone().sub(new T.Vector2(w / 2, h / 2))) < 0 ? -1 : 1;
      const reach = Math.max(
        0,
        ...limits.map((c) => sign * c.clone().sub(mid).dot(normal))
      );
      const maxOffset = Math.min(
        ...[p, q]
          .flatMap((c) => [
            (normal.x * sign > 0 ? w - 18 - c.x : 18 - c.x) /
              (normal.x * sign || 1e-9),
            (normal.y * sign > 0 ? h - 22 - c.y : 22 - c.y) /
              (normal.y * sign || 1e-9),
          ])
          .filter((n) => n > 0)
      );
      offset = Math.min(reach + offset * 0.64, maxOffset);
      const start = p.clone().addScaledVector(normal, sign * offset),
        end = q.clone().addScaledVector(normal, sign * offset);
      const centre = start.clone().lerp(end, 0.5);
      centre.x = T.MathUtils.clamp(centre.x, 54, w - 54);
      ctx.beginPath();
      ctx.strokeStyle = "#53636b";
      ctx.lineWidth = 1;
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.globalAlpha = 0.48;
      for (const [a, b] of [
        [p, start],
        [q, end],
      ]) {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x + normal.x * sign * 5, b.y + normal.y * sign * 5);
        ctx.moveTo(b.x - 3, b.y - 3);
        ctx.lineTo(b.x + 3, b.y + 3);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.font = "600 13px Figtree, sans-serif";
      const l = ctx.measureText(label).width + 16;
      ctx.fillStyle = "#f1f0ec";
      ctx.fillRect(centre.x - l / 2, centre.y - 11, l, 22);
      ctx.fillStyle = "#263b47";
      ctx.textAlign = "center";
      ctx.fillText(label, centre.x, centre.y + 4);
    };
    const b = scene.body,
      s = scene.wing;
    if (b)
      rule([0, 0, 0], [b.length, 0, 0], b.length.toFixed(2) + " m long", 42);
    if (s) {
      const x = s.x + s.root / 4 + s.reach * Math.tan((s.sweep * Math.PI) / 180);
      const y = s.y + s.reach * Math.tan((s.dihedral * Math.PI) / 180);
      rule(
        [x, y, -s.reach],
        [x, y, s.reach],
        (2 * s.reach).toFixed(2) + " m span",
        36
      );
    }
  }
  if (
    (view.discs || selected === "people") &&
    (view.camera === "orbit" || view.camera === "top" || view.camera === "side")
  ) {
    const guides = propExclusionGuides(scene);
    if (guides) {
      const isSide = view.camera === "side";
      const fills = isSide ? [guides.sideFill] : guides.planFills;
      const lines = isSide ? guides.sideLines : guides.planLines;
      ctx.save();
      ctx.beginPath();
      for (const poly of fills) {
        if (!poly.length) continue;
        const first = pixels(poly[0]);
        ctx.moveTo(first.x, first.y);
        for (let i = 1; i < poly.length; i++) {
          const p = pixels(poly[i]);
          ctx.lineTo(p.x, p.y);
        }
        ctx.closePath();
      }
      ctx.fillStyle = "rgba(232, 69, 43, 0.14)";
      ctx.fill("nonzero");
      ctx.beginPath();
      for (const seg of lines) {
        if (seg.length < 2) continue;
        const first = pixels(seg[0]);
        ctx.moveTo(first.x, first.y);
        for (let i = 1; i < seg.length; i++) {
          const p = pixels(seg[i]);
          ctx.lineTo(p.x, p.y);
        }
      }
      ctx.strokeStyle = "rgba(232, 69, 43, 0.82)";
      ctx.lineWidth = 1.75;
      ctx.setLineDash([7, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      if (view.camera === "top" || view.camera === "side") {
        const pt = pixels(isSide ? guides.sideAnchor : guides.planAnchor);
        const label = "±5° prop zone";
        ctx.font = "600 13px Figtree, sans-serif";
        const pad = ctx.measureText(label).width + 12;
        const cx = T.MathUtils.clamp(pt.x, pad / 2 + 8, w - pad / 2 - 8);
        const cy = T.MathUtils.clamp(pt.y, 18, h - 18);
        ctx.fillStyle = "rgba(241, 240, 236, 0.9)";
        ctx.fillRect(cx - pad / 2, cy - 10, pad, 20);
        ctx.fillStyle = "#b7361f";
        ctx.textAlign = "center";
        ctx.fillText(label, cx, cy + 4);
      }
      ctx.restore();
    }
  }
}

function createViewer(host: HTMLDivElement, overlay: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const canvas = renderer.domElement;
  host.prepend(canvas);
  const scene = new T.Scene();
  scene.background = new T.Color(0xf1f0ec);
  const env = studioLight(renderer);
  scene.environment = env.texture;
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.001, 500);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = false;
  controls.minZoom = 0.08;
  controls.maxZoom = 100;
  const key = new T.DirectionalLight(0xfff9eb, 2.15);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.normalBias = 0.004;
  const floor = createFloor();
  scene.add(
    key,
    key.target,
    new T.HemisphereLight(0xfffefa, 0xbab6ab, 1.02),
    floor.floor
  );
  let model = new T.Group(),
    props: ViewportProps | undefined;
  let extent = 1,
    centre = new T.Vector3(),
    width = 1,
    height = 1;
  let pending = 0;
  function draw() {
    pending = 0;
    if (!props) return;
    renderer.render(scene, camera);
    overlayMarks(props, model, camera, overlay);
  }
  const schedule = () => {
    if (!pending) pending = requestAnimationFrame(draw);
  };
  controls.addEventListener("change", schedule);
  function fit(reset: boolean) {
    const mode = props?.view.camera ?? "orbit";
    const directions = {
      top: [0, 0, 1],
      side: [0, -1, 0],
      front: [-1, 0, 0],
      orbit: [-0.91, -1.4, 0.78],
      cabin: [-1, 0, 0],
    };
    const direction = reset
      ? new T.Vector3().fromArray(directions[mode])
      : camera.position.clone().sub(controls.target);
    camera.up.set(0, 0, 1);
    if (mode === "top") camera.up.set(-1, 0, 0);
    controls.enableRotate = mode === "orbit";
    controls.target.copy(centre);
    camera.position
      .copy(centre)
      .addScaledVector(direction.normalize(), extent * 4);
    camera.far = extent * 16;
    camera.lookAt(centre);
    camera.updateMatrixWorld();
    const bounds = new T.Box3();
    const point = new T.Vector3(),
      mat = new T.Matrix4();
    model.traverse((o) => {
      if (!(o instanceof T.Mesh || o instanceof T.Line) || o.userData.ignore)
        return;
      mat.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld);
      const pos = o.geometry.getAttribute("position");
      for (let i = 0; i < pos.count; i++)
        bounds.expandByPoint(
          point.fromBufferAttribute(pos, i).applyMatrix4(mat)
        );
    });
    const size = bounds.getSize(point);
    const aspect = width / height;
    const half = Math.max(size.y / 1.4, size.x / aspect / 1.58, 0.01);
    camera.left = -half * aspect;
    camera.right = half * aspect;
    camera.top = half;
    camera.bottom = -half;
    camera.zoom = 1;
    const offset = bounds.getCenter(new T.Vector3());
    offset.z = 0;
    offset.applyQuaternion(camera.quaternion);
    camera.position.add(offset);
    controls.target.add(offset);
    camera.updateProjectionMatrix();
    controls.update();
    schedule();
  }
  const resize = new ResizeObserver(() => {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height);
    overlay.width = canvas.width;
    overlay.height = canvas.height;
    fit(false);
  });
  resize.observe(host);
  const down = new T.Vector2();
  function hit(e: PointerEvent) {
    const box = canvas.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.params.Line.threshold = extent * 0.003;
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - box.left)) / width - 1,
        1 - (2 * (e.clientY - box.top)) / height
      ),
      camera
    );
    const hits = ray
      .intersectObject(model, true)
      .filter((hit) => !hit.object.userData.ignore);
    let item: T.Object3D | undefined = (
      hits.find(
        (hit) =>
          hit.object instanceof T.Mesh && !hit.object.material.transparent
      ) ?? hits[0]
    )?.object;
    while (item && item.parent !== model) item = item.parent ?? undefined;
    return item?.name ?? null;
  }
  let moving: string | null = null;
  const drag = (e: PointerEvent) => {
    const units = (camera.right - camera.left) / (camera.zoom * width);
    const delta = new T.Vector3(
      (e.clientX - down.x) * units,
      (down.y - e.clientY) * units,
      0
    ).applyQuaternion(camera.quaternion);
    if (moving === "wing") delta.x = 0;
    return new T.Vector3(delta.x, delta.z, 0);
  };
  const matches = (o: T.Object3D) =>
    o.name === moving || (moving === "engines" && o.name === "prop");
  canvas.onpointerdown = (e) => {
    down.set(e.clientX, e.clientY);
    const id = hit(e);
    if (
      e.button === 0 &&
      id &&
      props?.onMove &&
      props.view.camera === "side" &&
      id === props.selected &&
      ["tail", "fin", "wing", "people", "tanks", "engines"].includes(id)
    ) {
      moving = id;
      controls.enabled = false;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
    }
  };
  canvas.onpointermove = (e) => {
    if (!moving) return;
    for (const o of model.children) if (matches(o)) o.position.copy(drag(e));
    schedule();
  };
  function release() {
    for (const o of model.children) if (matches(o)) o.position.set(0, 0, 0);
    moving = null;
    controls.enabled = true;
    canvas.style.cursor = "";
    schedule();
  }
  canvas.onpointercancel = release;
  canvas.onpointerup = (e) => {
    const distance = down.distanceTo(new T.Vector2(e.clientX, e.clientY));
    const id = hit(e);
    if (moving) {
      const delta = drag(e);
      if (distance > 5) props?.onMove?.(moving, delta.x, delta.y);
      release();
    }
    if (distance <= 5) props?.onSelect(id === props.selected ? null : id);
  };
  return {
    update(next: ViewportProps) {
      const prev = props;
      props = next;
      const reset =
        !prev ||
        next.view.fit !== prev.view.fit ||
        prev.view.camera !== next.view.camera;
      const rebuild =
        !prev ||
        prev.scene !== next.scene ||
        prev.selected !== next.selected ||
        prev.view.skin !== next.view.skin ||
        prev.view.discs !== next.view.discs;
      let changed = false;
      if (rebuild) {
        scene.remove(model);
        disposeTree(model);
        model = buildAircraft(
          next.scene,
          next.view.skin,
          next.view.discs,
          next.selected
        );
        model.rotation.x = Math.PI / 2;
        scene.add(model);
        model.updateMatrixWorld(true);
        const bounds = new T.Box3().setFromObject(model);
        const previous = extent;
        extent = bounds.isEmpty()
          ? 1
          : Math.max(0.01, bounds.getSize(new T.Vector3()).length());
        centre = bounds.getCenter(new T.Vector3());
        changed =
          Math.abs(extent / previous - 1) > 0.18 ||
          centre.distanceTo(controls.target) > extent * 0.42;
        const { gear } = next.scene;
        const level = bounds.isEmpty() ? 0 : bounds.min.z - extent * 0.034;
        floor.place(
          centre,
          gear ? gear.axle - gear.diameter / 2 : level,
          extent
        );
        key.position
          .copy(centre)
          .addScaledVector(new T.Vector3(-0.45, -0.65, 1.2), extent);
        key.target.position.copy(centre);
        Object.assign(key.shadow.camera, {
          left: -extent,
          right: extent,
          top: extent,
          bottom: -extent,
          near: 0.001,
          far: extent * 5,
        });
        key.shadow.camera.updateProjectionMatrix();
      }
      const solid = next.view.skin === "solid";
      key.castShadow = solid;
      for (const child of floor.floor.children) {
        if (child instanceof T.Mesh && child.material instanceof T.ShadowMaterial)
          child.visible = solid;
      }
      floor.floor.visible =
        next.view.camera === "orbit" || next.view.camera === "top";
      if (reset || changed) fit(reset);
      schedule();
    },
    destroy() {
      cancelAnimationFrame(pending);
      resize.disconnect();
      controls.dispose();
      disposeTree(scene);
      env.dispose();
      key.shadow.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

function ThreeView(props: ViewportProps) {
  const host = useRef<HTMLDivElement>(null),
    overlay = useRef<HTMLCanvasElement>(null);
  const viewer = useRef<ReturnType<typeof createViewer> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    try {
      viewer.current = createViewer(host.current!, overlay.current!);
    } catch {
      queueMicrotask(() => setFailed(true));
    }
    return () => {
      viewer.current?.destroy();
      viewer.current = null;
    };
  }, []);
  useEffect(() => viewer.current?.update(props), [props]);
  return (
    <div
      ref={host}
      className="absolute inset-0 lg:bottom-[112px] lg:top-[86px]"
    >
      <canvas
        ref={overlay}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      {failed && (
        <p role="alert" className="studio-panel absolute left-5 top-1/2 p-4">
          The 3D view needs WebGL 2. Cabin sections and placement entries remain
          available.
        </p>
      )}
    </div>
  );
}
export function Viewport(props: ViewportProps) {
  if (props.view.camera === "cabin") return <Cabin {...props} />;
  return <ThreeView {...props} />;
}
