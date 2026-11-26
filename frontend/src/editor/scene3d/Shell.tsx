/** Пол или рельеф, стены с проёмами, ограды и препятствия (SPEC §10). Масштаб: 100 см = 1. */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { DoubleSide, PlaneGeometry, Shape, ShapeGeometry, Vector3, type Group } from "three";
import { materialById } from "../../catalog/materials";
import type { Opening, Space } from "../domain/scene";
import { cmToScene as m } from "../domain/units";
import { bounds } from "../geometry/polygon";
import { edgeFrame, groundHeightAt, outlineVecs } from "../geometry/space";
import { surfaceTexture } from "./textures";

export const WALL_T = 12;

export function Floor({ space }: { space: Space }) {
  const tex = surfaceTexture(space.floor.materialId);
  const color = tex ? "#ffffff" : (materialById.get(space.floor.materialId)?.color ?? "#cccccc");
  const geometry = useMemo(() => {
    if (!space.terrain) {
      const shape = new Shape();
      space.outline.forEach(([x, z], i) => (i ? shape.lineTo(m(x), -m(z)) : shape.moveTo(m(x), -m(z))));
      return new ShapeGeometry(shape);
    }
    const b = bounds(outlineVecs(space));
    const g = new PlaneGeometry(m(b.maxX), m(b.maxZ), Math.ceil(b.maxX / 50), Math.ceil(b.maxZ / 50));
    g.translate(m(b.maxX) / 2, -m(b.maxZ) / 2, 0);
    const pos = g.attributes.position!;
    const uv = g.attributes.uv!;
    for (let i = 0; i < pos.count; i++) {
      pos.setZ(i, m(groundHeightAt(space, pos.getX(i) * 100, -pos.getY(i) * 100)));
      uv.setXY(i, pos.getX(i), pos.getY(i));
    }
    g.computeVertexNormals();
    return g;
  }, [space]);
  return (
    <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <meshStandardMaterial map={tex} color={color} roughness={space.floor.materialId.includes("marble") || space.floor.materialId.includes("tile") ? 0.35 : 0.85} />
    </mesh>
  );
}

/** Куски стены вокруг проёмов: [начало, конец вдоль стороны, низ, верх], см. */
function pieces(length: number, height: number, openings: Opening[]): Array<[number, number, number, number]> {
  const out: Array<[number, number, number, number]> = [];
  let cursor = 0;
  for (const o of [...openings].sort((a, b) => a.offsetCm - b.offsetCm)) {
    if (o.offsetCm > cursor) out.push([cursor, o.offsetCm, 0, height]);
    const end = o.offsetCm + o.widthCm;
    if (o.sillCm > 0) out.push([o.offsetCm, end, 0, Math.min(o.sillCm, height)]);
    const top = o.sillCm + o.heightCm;
    if (top < height) out.push([o.offsetCm, end, top, height]);
    cursor = end;
  }
  if (cursor < length) out.push([cursor, length, 0, height]);
  return out;
}

function Side({ space, edge }: { space: Space; edge: number }) {
  const ref = useRef<Group>(null);
  const f = edgeFrame(space, edge);
  const info = space.edges[edge]!;
  const openings = space.openings.filter((o) => o.edge === edge);
  const angle = -Math.atan2(f.dir[1], f.dir[0]);
  const mid = new Vector3(m(f.a[0] + (f.dir[0] * f.length) / 2), 0, m(f.a[1] + (f.dir[1] * f.length) / 2));
  const inward = new Vector3(f.inward[0], 0, f.inward[1]);
  // Знак: +1, если внутренняя нормаль смотрит в локальную +Z группы.
  const side = Math.sign(-f.dir[1] * f.inward[0] + f.dir[0] * f.inward[1]) || 1;

  // Ближние стены, на которые смотрят снаружи, скрываются, чтобы не закрывать интерьер.
  useFrame(({ camera }) => {
    if (ref.current && info.type === "wall") ref.current.visible = camera.position.clone().sub(mid).dot(inward) > -0.2;
  });

  if (info.type === "open") return null;
  const wallH = info.type === "wall" ? (space.heightCm ?? 250) : info.type === "fence" ? 110 : 130;
  const mat = info.materialId ?? "";
  const tex = info.type === "wall" && (mat === "brick_red" || mat === "panels_wood") ? surfaceTexture(mat) : null;
  const color = info.type === "hedge" ? "#47733c" : tex ? "#ffffff" : (materialById.get(mat)?.color ?? "#e9e6df");

  return (
    <group ref={ref} position={[m(f.a[0]), 0, m(f.a[1])]} rotation={[0, angle, 0]}>
      {pieces(f.length, wallH, info.type === "wall" ? openings : openings.map((o) => ({ ...o, sillCm: 0, heightCm: wallH }))).map(([s, e, y0, y1], i) => {
        if (e - s <= 0 || y1 - y0 <= 0) return null;
        if (info.type === "fence") {
          const n = Math.max(1, Math.round((e - s) / 25));
          return (
            <group key={i}>
              {Array.from({ length: n }, (_, k) => (
                <mesh key={k} position={[m(s + ((k + 0.5) * (e - s)) / n), m(wallH / 2), -side * m(4)]} castShadow receiveShadow>
                  <boxGeometry args={[m(9), m(wallH), m(3)]} />
                  <meshStandardMaterial color={color} />
                </mesh>
              ))}
              {[35, 90].map((y) => (
                <mesh key={y} position={[m((s + e) / 2), m(y), -side * m(6)]} castShadow>
                  <boxGeometry args={[m(e - s), m(7), m(3)]} />
                  <meshStandardMaterial color={color} />
                </mesh>
              ))}
            </group>
          );
        }
        const t = info.type === "hedge" ? 45 : WALL_T;
        return (
          <mesh key={i} position={[m((s + e) / 2), m((y0 + y1) / 2), -side * m(t / 2)]} receiveShadow castShadow={info.type === "hedge"}>
            <boxGeometry args={[m(e - s), m(y1 - y0), m(t)]} />
            <meshStandardMaterial map={tex} color={color} roughness={0.9} />
          </mesh>
        );
      })}
      {info.type === "wall"
        ? openings.map((o) => (
            <group key={o.id} position={[m(o.offsetCm + o.widthCm / 2), m(o.sillCm + o.heightCm / 2), -side * m(WALL_T / 2)]}>
              {/* Рама: две стойки и перекладины */}
              {[-1, 1].map((k) => (
                <mesh key={k} position={[(k * m(o.widthCm - 6)) / 2, 0, 0]}>
                  <boxGeometry args={[m(6), m(o.heightCm), m(WALL_T + 2)]} />
                  <meshStandardMaterial color="#7a5a40" />
                </mesh>
              ))}
              {(o.kind === "window" ? [-1, 1] : [1]).map((k) => (
                <mesh key={k} position={[0, (k * m(o.heightCm - 6)) / 2, 0]}>
                  <boxGeometry args={[m(o.widthCm), m(6), m(WALL_T + 2)]} />
                  <meshStandardMaterial color="#7a5a40" />
                </mesh>
              ))}
              {o.kind === "window" ? (
                <mesh>
                  <planeGeometry args={[m(o.widthCm - 10), m(o.heightCm - 10)]} />
                  <meshStandardMaterial color="#b9dcef" transparent opacity={0.28} roughness={0.05} side={DoubleSide} />
                </mesh>
              ) : null}
              {o.kind === "door" ? (
                <mesh position={[0, -m(3), -side * m(2)]} receiveShadow>
                  <boxGeometry args={[m(o.widthCm - 12), m(o.heightCm - 10), m(5)]} />
                  <meshStandardMaterial color="#9a7150" roughness={0.6} />
                </mesh>
              ) : null}
            </group>
          ))
        : null}
    </group>
  );
}

export function Walls({ space }: { space: Space }) {
  return (
    <>
      {space.outline.map((_, i) => (
        <Side key={i} space={space} edge={i} />
      ))}
    </>
  );
}

export function Obstacles({ space }: { space: Space }) {
  return (
    <>
      {space.obstacles.map((o) => {
        const y = m(groundHeightAt(space, o.xCm, o.zCm));
        const w = m(o.widthCm);
        const d = m(o.depthCm);
        const h = m(o.heightCm ?? { column: space.heightCm ?? 400, pool: 0, flowerbed: 40, tree: 450, block: 100 }[o.kind]);
        return (
          <group key={o.id} position={[m(o.xCm), y, m(o.zCm)]} rotation={[0, (-o.rotationDeg * Math.PI) / 180, 0]}>
            {o.kind === "pool" ? (
              <>
                <mesh position={[0, 0.02, 0]} receiveShadow>
                  <boxGeometry args={[w, 0.04, d]} />
                  <meshStandardMaterial color="#3fa7d6" roughness={0.05} metalness={0.3} />
                </mesh>
                <mesh position={[0, 0.01, 0]}>
                  <boxGeometry args={[w + 0.3, 0.02, d + 0.3]} />
                  <meshStandardMaterial color="#e8e4dc" />
                </mesh>
              </>
            ) : o.kind === "tree" ? (
              <>
                <mesh position={[0, h * 0.3, 0]} castShadow>
                  <cylinderGeometry args={[w * 0.08, w * 0.12, h * 0.6, 10]} />
                  <meshStandardMaterial color="#7a5638" />
                </mesh>
                <mesh position={[0, h * 0.72, 0]} castShadow>
                  <icosahedronGeometry args={[Math.max(w * 0.6, 0.6), 2]} />
                  <meshStandardMaterial color="#4f7f45" flatShading />
                </mesh>
              </>
            ) : (
              <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
                {o.shape === "round" ? <cylinderGeometry args={[w / 2, w / 2, h, 24]} /> : <boxGeometry args={[w, h, d]} />}
                <meshStandardMaterial color={o.kind === "column" ? "#ece8e0" : o.kind === "flowerbed" ? "#8a5a45" : "#b5b0a8"} />
              </mesh>
            )}
          </group>
        );
      })}
    </>
  );
}
