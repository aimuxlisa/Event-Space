/** 3D-вид: орбитальная камера 360°, тени, свет по времени суток, перенос предметов мышью. */
import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { ACESFilmicToneMapping, DirectionalLight, Object3D, Plane, Raycaster, Vector2, Vector3 } from "three";
import { CATALOG_BY_ID } from "../../catalog/geometry";
import type { SceneDoc } from "../domain/scene";
import { cmToScene as m } from "../domain/units";
import { supportSurfacesWorld } from "../geometry/placement";
import { bounds, pointInPolygon } from "../geometry/polygon";
import { edgeFrame, outlineVecs } from "../geometry/space";
import type { Pointer } from "../interaction/snap";
import { justPlaced, registerProjector, useEditorStore } from "../store/editorStore";
import { selectDoc, useProjectStore } from "../store/projectStore";
import { ItemMesh } from "./ItemMesh";
import { lightingForTime, type Lighting } from "./lighting";
import { Floor, Obstacles, Walls } from "./Shell";

/** Не больше этого числа настоящих источников света от предметов (SPEC §10). */
const MAX_LAMPS = 16;

/** Экранная точка → координаты проекта лучом камеры. */
function Projector3D() {
  const { camera, gl } = useThree();
  useEffect(
    () =>
      registerProjector("scene", (clientX, clientY, mount) => {
        const r = gl.domElement.getBoundingClientRect();
        if (!r.width || clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return null;
        const doc = selectDoc(useProjectStore.getState());
        if (!doc) return null;
        const ray = new Raycaster();
        ray.setFromCamera(new Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), camera);
        const hit = new Vector3();
        const atHeight = (yCm: number): Pointer | null => (ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -m(yCm)), hit) ? { x: hit.x * 100, z: hit.z * 100 } : null);

        if (mount === "wall") {
          let best: { d: number; p: Pointer } | null = null;
          for (let e = 0; e < doc.space.outline.length; e++) {
            const type = doc.space.edges[e]?.type;
            if (type !== "wall" && type !== "fence") continue;
            const f = edgeFrame(doc.space, e);
            const n = new Vector3(f.inward[0], 0, f.inward[1]);
            if (ray.ray.direction.dot(n) >= 0) continue; // смотрим на стену снаружи
            const plane = new Plane().setFromNormalAndCoplanarPoint(n, new Vector3(m(f.a[0]), 0, m(f.a[1])));
            const at = new Vector3();
            if (!ray.ray.intersectPlane(plane, at)) continue;
            const along = (at.x * 100 - f.a[0]) * f.dir[0] + (at.z * 100 - f.a[1]) * f.dir[1];
            const y = at.y * 100;
            const top = type === "wall" ? (doc.space.heightCm ?? 250) : 130;
            if (along < 0 || along > f.length || y < 0 || y > top) continue;
            const d = at.distanceTo(ray.ray.origin);
            if (!best || d < best.d) best = { d, p: { x: at.x * 100, z: at.z * 100, wall: { edge: e, y } } };
          }
          return best?.p ?? atHeight(0);
        }
        if (mount === "surface") {
          const surfaces = doc.items.flatMap((i) => {
            const g = CATALOG_BY_ID.get(i.catalogId);
            return g ? supportSurfacesWorld(i, g) : [];
          });
          for (const s of surfaces.sort((a, b) => b.y - a.y)) {
            const p = atHeight(s.y);
            if (p && pointInPolygon([p.x, p.z], s.foot)) return p;
          }
        }
        return atHeight(0);
      }),
    [camera, gl],
  );
  return null;
}

function Sun({ light, doc }: { light: Lighting; doc: SceneDoc }) {
  const ref = useRef<DirectionalLight>(null);
  const target = useMemo(() => new Object3D(), []);
  const b = bounds(outlineVecs(doc.space));
  const cx = m(b.maxX) / 2;
  const cz = m(b.maxZ) / 2;
  const radius = Math.hypot(cx, cz) + 2;
  target.position.set(cx, 0, cz);
  useEffect(() => {
    const cam = ref.current?.shadow.camera;
    if (!cam) return;
    cam.left = cam.bottom = -radius;
    cam.right = cam.top = radius;
    cam.near = 0.1;
    cam.far = radius * 5;
    cam.updateProjectionMatrix();
  }, [radius]);
  return (
    <>
      <primitive object={target} />
      <directionalLight
        ref={ref}
        target={target}
        position={[cx + light.sunDir[0] * radius * 2, light.sunDir[1] * radius * 2, cz + light.sunDir[2] * radius * 2]}
        color={light.sunColor}
        intensity={light.sunIntensity}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.02}
        shadow-radius={4}
      />
    </>
  );
}

function World({ doc }: { doc: SceneDoc }) {
  const drag = useEditorStore((s) => s.drag);
  const selectedId = useEditorStore((s) => s.selectedId);
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  const light = lightingForTime(doc.environment.timeOfDay);

  useEffect(() => {
    if (controls) controls.enabled = !drag;
  }, [controls, drag]);

  const shown = doc.items.filter((i) => i.id !== drag?.item.id || !drag.moved);
  const lamps = shown
    .flatMap((i) => {
      const e = CATALOG_BY_ID.get(i.catalogId);
      return e?.light && i.light?.on ? [{ i, e }] : [];
    })
    .slice(0, MAX_LAMPS);

  return (
    <>
      <color attach="background" args={[light.skyColor]} />
      <hemisphereLight args={[light.night ? "#5a6c9c" : "#ffffff", "#8a7a66", light.ambientIntensity * 1.5]} />
      <Sun light={light} doc={doc} />
      {doc.space.kind === "outdoor" ? (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} receiveShadow>
          <planeGeometry args={[600, 600]} />
          <meshStandardMaterial color={light.night ? "#27331f" : "#7c9a5c"} />
        </mesh>
      ) : null}
      <Floor space={doc.space} />
      <Walls space={doc.space} />
      <Obstacles space={doc.space} />
      {shown.map((item) => (
        <ItemMesh
          key={item.id}
          item={item}
          state={item.id === selectedId ? "selected" : "normal"}
          onDown={(e) => {
            if (e.button !== 0 || useEditorStore.getState().drag) return;
            e.stopPropagation();
            if (controls) controls.enabled = false;
            useEditorStore.getState().startMove(item.id, [e.clientX, e.clientY], e.altKey);
          }}
        />
      ))}
      {drag && drag.moved && drag.over ? <ItemMesh item={drag.item} state={drag.result.valid ? "ok" : "bad"} /> : null}
      {lamps.map(({ i, e }, n) => (
        <pointLight
          key={i.id}
          position={[m(i.xCm), m(i.yCm + e.light!.y * i.scale), m(i.zCm)]}
          color={i.light!.color}
          // Днём лампы заметно слабее солнца, ночью — основной свет.
          intensity={e.light!.intensity * i.light!.intensity * (light.night ? 0.5 : 0.18)}
          distance={e.light!.distance}
          decay={1.6}
          castShadow={n < 2}
          shadow-bias={-0.002}
        />
      ))}
      <Projector3D />
    </>
  );
}

export default function Scene3D() {
  const doc = useProjectStore(selectDoc);
  const initial = useMemo(() => {
    if (!doc) return null;
    const b = bounds(outlineVecs(doc.space));
    const cx = m(b.maxX) / 2;
    const cz = m(b.maxZ) / 2;
    const size = Math.max(m(b.maxX), m(b.maxZ));
    return { target: new Vector3(cx, 0.6, cz), position: new Vector3(cx + size * 0.6, size * 1.0 + 2, cz + size * 1.12) };
    // Камера ставится один раз при открытии проекта.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!doc || !initial) return null;
  return (
    <Canvas
      shadows="soft"
      dpr={[1, 1.5]}
      camera={{ position: initial.position, fov: 45, near: 0.1, far: 1500 }}
      gl={{ toneMapping: ACESFilmicToneMapping, preserveDrawingBuffer: true }}
      onPointerMissed={(e) => e.button === 0 && !useEditorStore.getState().drag && !justPlaced() && useEditorStore.getState().select(null)}
      data-testid="scene3d"
    >
      <World doc={doc} />
      <OrbitControls makeDefault target={initial.target} maxPolarAngle={Math.PI / 2 - 0.03} minDistance={1} maxDistance={250} />
    </Canvas>
  );
}
