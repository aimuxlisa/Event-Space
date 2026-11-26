/**
 * Проверка геометрии пространства: контур, границы, проёмы, препятствия, рельеф (SPEC §5.3, §6).
 * Схема (domain/scene.ts) уже проверила типы и ссылки; здесь — то, что зависит от геометрии.
 */
import { LIMITS, OBSTACLE_LIMITS, OPENING_LIMITS, type Obstacle, type Opening, type Space } from "../domain/scene";
import { EPS_CM, formatLengthCm } from "../domain/units";
import { area, bounds, circlePolygon, convexInsidePolygon, convexOverlap, dist, obbCorners, selfIntersections, sub, type Vec } from "./polygon";

export interface SpaceIssue {
  code: string;
  path: string;
  message: string;
}

export const outlineVecs = (space: Space): Vec[] => space.outline.map(([x, z]) => [x, z] as Vec);

export function edgeSegment(space: Space, edge: number): [Vec, Vec] {
  const n = space.outline.length;
  const a = space.outline[edge % n]!;
  const b = space.outline[(edge + 1) % n]!;
  return [
    [a[0], a[1]],
    [b[0], b[1]],
  ];
}

export const edgeLength = (space: Space, edge: number): number => {
  const [a, b] = edgeSegment(space, edge);
  return dist(a, b);
};

/** Единичный вектор вдоль ребра и внутренняя нормаль (смотрит внутрь площадки). */
export function edgeFrame(space: Space, edge: number): { a: Vec; dir: Vec; inward: Vec; length: number } {
  const [a, b] = edgeSegment(space, edge);
  const d = sub(b, a);
  const length = Math.hypot(d[0], d[1]);
  const dir: Vec = [d[0] / length, d[1] / length];
  // Для обхода против часовой (на плане с осью Z вниз — положительная площадь) внутрь смотрит левая нормаль.
  const ccw = signedAreaSign(space) > 0;
  const inward: Vec = ccw ? [-dir[1], dir[0]] : [dir[1], -dir[0]];
  return { a, dir, inward, length };
}

function signedAreaSign(space: Space): number {
  let s = 0;
  const o = space.outline;
  for (let i = 0; i < o.length; i++) {
    const a = o[i]!;
    const b = o[(i + 1) % o.length]!;
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.sign(s);
}

/** Контур препятствия на плане: прямоугольник с поворотом или круг (16 вершин). */
export function obstacleFootprint(o: Obstacle): Vec[] {
  if (o.shape === "round") return circlePolygon(o.xCm, o.zCm, Math.max(o.widthCm, o.depthCm) / 2, 16);
  return obbCorners({ cx: o.xCm, cz: o.zCm, hw: o.widthCm / 2, hd: o.depthCm / 2, angleDeg: o.rotationDeg });
}

const KIND_RU: Record<Opening["kind"], string> = { door: "Дверь", window: "Окно", arch: "Арка" };
const OBSTACLE_RU: Record<Obstacle["kind"], string> = { column: "Колонна", pool: "Бассейн", flowerbed: "Клумба", tree: "Дерево", block: "Препятствие" };

export function validateSpace(space: Space): SpaceIssue[] {
  const out: SpaceIssue[] = [];
  const push = (code: string, path: string, message: string) => out.push({ code, path, message });
  const poly = outlineVecs(space);
  const n = poly.length;

  // Контур
  const b = bounds(poly);
  const w = b.maxX - b.minX;
  const d = b.maxZ - b.minZ;
  if (w < LIMITS.sideMin || d < LIMITS.sideMin) push("OUTLINE_TOO_SMALL", "space.outline", `Пространство должно быть не меньше ${LIMITS.sideMin} см в каждую сторону`);
  if (w > LIMITS.sideMax || d > LIMITS.sideMax) push("OUTLINE_TOO_LARGE", "space.outline", `Пространство не больше ${LIMITS.sideMax / 100} м в каждую сторону`);
  for (let i = 0; i < n; i++) {
    if (dist(poly[i]!, poly[(i + 1) % n]!) < 1) push("EDGE_DEGENERATE", `space.outline.${i}`, "Две вершины контура совпадают");
  }
  const crossings = selfIntersections(poly);
  if (crossings.length) push("OUTLINE_SELF_INTERSECTS", "space.outline", "Стороны контура пересекаются");
  if (area(poly) < 1) push("OUTLINE_NO_AREA", "space.outline", "У контура нет площади");
  const outlineOk = out.length === 0;

  // Проёмы
  const byEdge = new Map<number, Opening[]>();
  space.openings.forEach((o, i) => {
    const path = `space.openings.${i}`;
    const lim = OPENING_LIMITS[o.kind];
    const name = KIND_RU[o.kind];
    if (o.widthCm < lim.width[0] || o.widthCm > lim.width[1]) push("OPENING_SIZE", path, `${name}: ширина от ${lim.width[0]} до ${lim.width[1]} см`);
    if (o.heightCm < lim.height[0] || o.heightCm > lim.height[1]) push("OPENING_SIZE", path, `${name}: высота от ${lim.height[0]} до ${lim.height[1]} см`);
    if (o.sillCm < lim.sill[0] || o.sillCm > lim.sill[1]) push("OPENING_SIZE", path, o.kind === "window" ? `Окно: подоконник от 0 до ${lim.sill[1]} см` : `${name} начинается от пола`);
    const edgeType = space.edges[o.edge]?.type;
    if (edgeType === "open") push("OPENING_ON_OPEN_EDGE", path, `${name}: у этой стороны нет стены или ограды`);
    if (o.kind === "window" && space.kind === "outdoor") push("WINDOW_OUTDOOR", path, "Окна бывают только в помещении");
    if (outlineOk && o.edge < n) {
      const L = edgeLength(space, o.edge);
      if (o.offsetCm + o.widthCm > L + EPS_CM) push("OPENING_OUTSIDE_EDGE", path, `${name} выходит за стену: длина стены ${formatLengthCm(L)}`);
    }
    if (space.heightCm !== null && o.sillCm + o.heightCm > space.heightCm) push("OPENING_ABOVE_CEILING", path, `${name} выше потолка (${space.heightCm} см)`);
    byEdge.set(o.edge, [...(byEdge.get(o.edge) ?? []), o]);
  });
  for (const list of byEdge.values()) {
    const sorted = [...list].sort((a, c) => a.offsetCm - c.offsetCm);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]!;
      const cur = sorted[i]!;
      if (prev.offsetCm + prev.widthCm > cur.offsetCm + EPS_CM) {
        push("OPENINGS_OVERLAP", `space.openings.${space.openings.indexOf(cur)}`, `${KIND_RU[cur.kind]} пересекается с соседним проёмом`);
      }
    }
  }

  // Препятствия
  const feet = space.obstacles.map(obstacleFootprint);
  space.obstacles.forEach((o, i) => {
    const path = `space.obstacles.${i}`;
    const [lo, hi] = OBSTACLE_LIMITS[o.kind];
    if (Math.max(o.widthCm, o.depthCm) > hi || Math.min(o.widthCm, o.depthCm) < lo) push("OBSTACLE_SIZE", path, `${OBSTACLE_RU[o.kind]}: размер от ${lo} до ${hi} см`);
    if (o.kind === "pool" && space.kind === "indoor") push("POOL_INDOOR", path, "Бассейн можно добавить только на открытой площадке");
    if (space.heightCm !== null && o.heightCm !== null && o.heightCm > space.heightCm) push("OBSTACLE_ABOVE_CEILING", path, `${OBSTACLE_RU[o.kind]} выше потолка`);
    if (outlineOk && !convexInsidePolygon(feet[i]!, poly)) push("OBSTACLE_OUTSIDE", path, `${OBSTACLE_RU[o.kind]} выходит за пределы пространства`);
    for (let j = 0; j < i; j++) {
      if (convexOverlap(feet[i]!, feet[j]!)) push("OBSTACLES_OVERLAP", path, `${OBSTACLE_RU[o.kind]} пересекается с другим препятствием`);
    }
  });

  // Рельеф: сетка с шагом 100 см покрывает пространство целиком.
  if (space.terrain) {
    const rows = space.terrain.heights.length;
    const cols = space.terrain.heights[0]?.length ?? 0;
    const needCols = Math.ceil(b.maxX / LIMITS.terrainStep) + 1;
    const needRows = Math.ceil(b.maxZ / LIMITS.terrainStep) + 1;
    if (cols < needCols || rows < needRows) push("TERRAIN_TOO_SMALL", "space.terrain", `Сетка рельефа должна быть не меньше ${needCols} × ${needRows} точек`);
  }
  return out;
}

/** Высота опор на рельефе в точке (билинейная интерполяция), см; без рельефа — 0. */
export function groundHeightAt(space: Space, x: number, z: number): number {
  const t = space.terrain;
  if (!t) return 0;
  const step = t.stepCm;
  const rows = t.heights.length;
  const cols = t.heights[0]!.length;
  const fx = Math.min(Math.max(x / step, 0), cols - 1);
  const fz = Math.min(Math.max(z / step, 0), rows - 1);
  const x0 = Math.min(Math.floor(fx), cols - 2);
  const z0 = Math.min(Math.floor(fz), rows - 2);
  const tx = fx - x0;
  const tz = fz - z0;
  const h = (r: number, c: number) => t.heights[r]![c]!;
  const top = h(z0, x0) * (1 - tx) + h(z0, x0 + 1) * tx;
  const bottom = h(z0 + 1, x0) * (1 - tx) + h(z0 + 1, x0 + 1) * tx;
  return top * (1 - tz) + bottom * tz;
}

/**
 * Наибольший уклон рельефа под контуром, градусы. Берутся вершины контура, центр
 * и узлы сетки внутри него; уклон — наибольший перепад на единицу расстояния между ними.
 */
export function maxSlopeDeg(space: Space, footprint: readonly Vec[]): number {
  if (!space.terrain) return 0;
  const step = space.terrain.stepCm;
  const pts: Vec[] = [...footprint];
  const c = footprint.reduce<Vec>((acc, p) => [acc[0] + p[0] / footprint.length, acc[1] + p[1] / footprint.length], [0, 0]);
  pts.push(c);
  const bb = bounds(footprint);
  for (let x = Math.ceil(bb.minX / step) * step; x <= bb.maxX; x += step) {
    for (let z = Math.ceil(bb.minZ / step) * step; z <= bb.maxZ; z += step) pts.push([x, z]);
  }
  const hs = pts.map((p) => groundHeightAt(space, p[0], p[1]));
  let worst = 0;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const dd = dist(pts[i]!, pts[j]!);
      if (dd < 1) continue;
      worst = Math.max(worst, Math.abs(hs[i]! - hs[j]!) / dd);
    }
  }
  return (Math.atan(worst) * 180) / Math.PI;
}
