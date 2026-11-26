import { useGLTF } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import { Component, memo, Suspense, useMemo, type ReactNode } from "react";
import type { Mesh } from "three";
import { CATALOG_BY_ID } from "../../catalog/geometry";
import type { CatalogEntry, Part } from "../../catalog/types";
import type { Item } from "../domain/scene";
import { cmToScene as m } from "../domain/units";

type State = "normal" | "selected" | "ok" | "bad";
const BOX_COLOR: Record<State, string> = { normal: "#999999", selected: "#8b7bff", ok: "#4cc38a", bad: "#ff6b63" };

function PartMesh({ part, color }: { part: Part; color: string }) {
  const [a, b, c] = part.size;
  return (
    <mesh position={[m(part.at[0]), m(part.at[1]), m(part.at[2])]} rotation={part.shape === "torus" ? [Math.PI / 2, 0, 0] : undefined} castShadow={!part.glow} receiveShadow>
      {part.shape === "box" ? <boxGeometry args={[m(a), m(b), m(c)]} /> : null}
      {part.shape === "cyl" || part.shape === "cone" ? <cylinderGeometry args={[m(c), m(a), m(b), 28]} /> : null}
      {part.shape === "sphere" ? <sphereGeometry args={[m(a), 18, 14]} /> : null}
      {part.shape === "torus" ? <torusGeometry args={[m(a), m(b), 10, 40]} /> : null}
      <meshStandardMaterial color={color} roughness={part.metal ? 0.28 : 0.7} metalness={part.metal ? 0.85 : 0} emissive={part.glow ? color : "#000000"} emissiveIntensity={part.glow ? 0.9 : 0} />
    </mesh>
  );
}

function Gltf({ entry }: { entry: CatalogEntry }) {
  const { scene } = useGLTF(entry.model!.url);
  const copy = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((o) => {
      if ((o as Mesh).isMesh) o.castShadow = o.receiveShadow = true;
    });
    return c;
  }, [scene]);
  const [x, y, z] = entry.model!.offset as [number, number, number];
  // Модель в метрах, смещение — в см.
  return <primitive object={copy} position={[m(x), m(y), m(z)]} />;
}

function Placeholder({ entry, color }: { entry: CatalogEntry; color: string }) {
  const { w, h, d } = entry.sizeCm;
  return (
    <mesh position={[0, m(h) / 2, 0]}>
      <boxGeometry args={[m(w), m(h), m(d)]} />
      <meshBasicMaterial color={color} wireframe />
    </mesh>
  );
}

/** Ошибка загрузки одной модели не останавливает редактор (SPEC §11). */
class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export const ItemMesh = memo(function ItemMesh({ item, state = "normal", onDown }: { item: Item; state?: State; onDown?: (e: ThreeEvent<PointerEvent>) => void }) {
  const entry = CATALOG_BY_ID.get(item.catalogId);
  if (!entry) return null;
  const { w, h, d } = entry.sizeCm;
  return (
    <group position={[m(item.xCm), m(item.yCm), m(item.zCm)]} rotation={[0, (-item.rotationDeg * Math.PI) / 180, 0]} scale={item.scale} onPointerDown={onDown}>
      {entry.model ? (
        <ModelBoundary fallback={<Placeholder entry={entry} color="#ff6b63" />}>
          <Suspense fallback={<Placeholder entry={entry} color="#8b7bff" />}>
            <Gltf entry={entry} />
          </Suspense>
        </ModelBoundary>
      ) : (
        entry.parts.map((p, i) => <PartMesh key={i} part={p} color={(p.slot && item.materials[p.slot]) || p.color} />)
      )}
      {state !== "normal" ? (
        <mesh position={[0, m(h) / 2, 0]} raycast={() => null}>
          <boxGeometry args={[m(w + 4), m(h + 4), m(d + 4)]} />
          <meshBasicMaterial color={BOX_COLOR[state]} transparent opacity={state === "selected" ? 0.9 : 0.35} wireframe={state === "selected"} depthWrite={false} />
        </mesh>
      ) : null}
    </group>
  );
});
