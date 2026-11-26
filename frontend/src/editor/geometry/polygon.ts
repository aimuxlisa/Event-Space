/**
 * Чистая планиметрия в сантиметрах (SPEC §6). Без React и Three.js.
 * Плоскость плана — X вправо, Z вниз (как на SVG-плане).
 */
import { EPS_CM } from "../domain/units";

export type Vec = readonly [number, number];

export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]];
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1]];
export const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1];
export const cross = (a: Vec, b: Vec): number => a[0] * b[1] - a[1] * b[0];
export const len = (a: Vec): number => Math.hypot(a[0], a[1]);
export const dist = (a: Vec, b: Vec): number => len(sub(a, b));

/** Ориентированная площадь (формула шнурования), см². */
export function signedArea(poly: readonly Vec[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

export const area = (poly: readonly Vec[]): number => Math.abs(signedArea(poly));

export function perimeter(poly: readonly Vec[]): number {
  let p = 0;
  for (let i = 0; i < poly.length; i++) p += dist(poly[i]!, poly[(i + 1) % poly.length]!);
  return p;
}

export interface Bounds {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

export function bounds(points: readonly Vec[]): Bounds {
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of points) {
    minX = Math.min(minX, x);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxZ = Math.max(maxZ, z);
  }
  return { minX, minZ, maxX, maxZ };
}

export const boundsOverlap = (a: Bounds, b: Bounds, eps = EPS_CM): boolean =>
  a.minX < b.maxX - eps && b.minX < a.maxX - eps && a.minZ < b.maxZ - eps && b.minZ < a.maxZ - eps;

/** Расстояние от точки до отрезка. */
export function distToSegment(p: Vec, a: Vec, b: Vec): number {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 === 0) return dist(p, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
  return dist(p, add(a, [ab[0] * t, ab[1] * t]));
}

/** Точка внутри многоугольника или на его границе (с допуском). */
export function pointInPolygon(p: Vec, poly: readonly Vec[], eps = EPS_CM): boolean {
  for (let i = 0; i < poly.length; i++) {
    if (distToSegment(p, poly[i]!, poly[(i + 1) % poly.length]!) <= eps) return true;
  }
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!;
    const [xj, zj] = poly[j]!;
    if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Строго внутри (не ближе допуска к границе). */
export function pointStrictlyInside(p: Vec, poly: readonly Vec[], eps = EPS_CM): boolean {
  for (let i = 0; i < poly.length; i++) {
    if (distToSegment(p, poly[i]!, poly[(i + 1) % poly.length]!) <= eps) return false;
  }
  return pointInPolygon(p, poly, 0);
}

/**
 * Собственное пересечение отрезков: пересекаются во внутренних точках обоих.
 * Касание концом или наложение на одной прямой собственным пересечением не считается.
 */
export function segmentsProperlyIntersect(a: Vec, b: Vec, c: Vec, d: Vec, eps = 1e-9): boolean {
  const d1 = cross(sub(b, a), sub(c, a));
  const d2 = cross(sub(b, a), sub(d, a));
  const d3 = cross(sub(d, c), sub(a, c));
  const d4 = cross(sub(d, c), sub(b, c));
  return ((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) && ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps));
}

/** Любое пересечение или касание отрезков (для поиска самопересечений контура). */
export function segmentsTouch(a: Vec, b: Vec, c: Vec, d: Vec, eps = EPS_CM): boolean {
  if (segmentsProperlyIntersect(a, b, c, d)) return true;
  return distToSegment(a, c, d) <= eps || distToSegment(b, c, d) <= eps || distToSegment(c, a, b) <= eps || distToSegment(d, a, b) <= eps;
}

/** Номера пар рёбер, которые пересекаются (несоседние рёбра не должны даже касаться). */
export function selfIntersections(poly: readonly Vec[]): Array<[number, number]> {
  const n = poly.length;
  const out: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const adjacent = j === i + 1 || (i === 0 && j === n - 1);
      const a = poly[i]!;
      const b = poly[(i + 1) % n]!;
      const c = poly[j]!;
      const d = poly[(j + 1) % n]!;
      if (adjacent) {
        // Соседние рёбра делят вершину; плохо, если они идут назад друг по другу.
        const shared = j === i + 1 ? b : a;
        const p = j === i + 1 ? a : b;
        const q = j === i + 1 ? d : c;
        const u = sub(p, shared);
        const v = sub(q, shared);
        if (Math.abs(cross(u, v)) < 1e-9 && dot(u, v) > 0) out.push([i, j]);
      } else if (segmentsTouch(a, b, c, d)) out.push([i, j]);
    }
  }
  return out;
}

/** Ориентированный прямоугольник: центр, полуразмеры, угол (градусы, по часовой на плане). */
export interface OBB {
  cx: number;
  cz: number;
  hw: number;
  hd: number;
  angleDeg: number;
}

export function obbCorners(o: OBB): Vec[] {
  const a = (o.angleDeg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const pts: Vec[] = [
    [-o.hw, -o.hd],
    [o.hw, -o.hd],
    [o.hw, o.hd],
    [-o.hw, o.hd],
  ];
  return pts.map(([x, z]) => [o.cx + x * c - z * s, o.cz + x * s + z * c] as Vec);
}

/** Многоугольник-круг из n вершин (круг из опроса — 32 вершины, SPEC §6.11). */
export function circlePolygon(cx: number, cz: number, r: number, n = 32): Vec[] {
  return Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n;
    return [cx + r * Math.cos(t), cz + r * Math.sin(t)] as Vec;
  });
}

function project(poly: readonly Vec[], axis: Vec): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const p of poly) {
    const v = dot(p, axis);
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  return [min, max];
}

/**
 * Пересекаются ли два выпуклых многоугольника с проникновением больше допуска
 * (теорема о разделяющей оси, SPEC §8.3). Касание — не пересечение.
 */
export function convexOverlap(a: readonly Vec[], b: readonly Vec[], eps = EPS_CM): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const e = sub(poly[(i + 1) % poly.length]!, poly[i]!);
      const l = len(e);
      if (l === 0) continue;
      const axis: Vec = [-e[1] / l, e[0] / l];
      const [amin, amax] = project(a, axis);
      const [bmin, bmax] = project(b, axis);
      if (amax <= bmin + eps || bmax <= amin + eps) return false;
    }
  }
  return true;
}

/**
 * Выпуклый многоугольник полностью внутри (возможно, невыпуклого) контура:
 * все вершины внутри или на границе, ни одна вершина контура не торчит внутрь,
 * рёбра не пересекаются собственным образом.
 */
export function convexInsidePolygon(shape: readonly Vec[], outline: readonly Vec[], eps = EPS_CM): boolean {
  if (!shape.every((p) => pointInPolygon(p, outline, eps))) return false;
  if (outline.some((v) => pointStrictlyInside(v, shape, eps))) return false;
  for (let i = 0; i < shape.length; i++) {
    for (let j = 0; j < outline.length; j++) {
      if (segmentsProperlyIntersect(shape[i]!, shape[(i + 1) % shape.length]!, outline[j]!, outline[(j + 1) % outline.length]!, eps)) return false;
    }
  }
  return true;
}
