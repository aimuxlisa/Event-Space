/**
 * «Куда встанет предмет под курсором» — одна чистая функция для плана и 3D (SPEC §9, §11).
 * Учитывает способ установки: пол, платформа, поверхность, потолок, стена, покрытие.
 */
import type { CatalogEntry } from "../../catalog/types";
import type { CatalogIndex } from "../domain/catalog";
import type { Item, SceneDoc } from "../domain/scene";
import { normalizeDeg } from "../domain/units";
import { supportSurfacesWorld } from "../geometry/placement";
import { dot, pointInPolygon, type Vec } from "../geometry/polygon";
import { edgeFrame, groundHeightAt } from "../geometry/space";

export const GRID_CM = 5;

/** Точка под курсором на плане; для настенных предметов 3D передаёт сторону и высоту. */
export interface Pointer {
  x: number;
  z: number;
  wall?: { edge: number; y: number };
  /** Alt — без привязки к сетке. */
  free?: boolean;
}

const snapTo = (v: number, free: boolean | undefined) => (free ? Math.round(v) : Math.round(v / GRID_CM) * GRID_CM);

export function newItem(entry: CatalogEntry, id: string, layerId: string): Item {
  return {
    id,
    catalogId: entry.id,
    assetVersion: 1,
    xCm: 0,
    zCm: 0,
    yCm: 0,
    rotationDeg: 0,
    scale: 1,
    mount: entry.mount,
    supportId: null,
    wallEdge: null,
    materials: {},
    layerId,
    groupId: null,
    light: entry.light ? { on: true, color: entry.light.color, intensity: 1 } : null,
    span: null,
  };
}

/** Высота настенного предмета по умолчанию: шторы — от пола, остальное — на уровне глаз. */
function defaultWallY(entry: { sizeCm: { h: number } }): number {
  return entry.sizeCm.h >= 200 ? 0 : Math.max(0, Math.round(150 - entry.sizeCm.h / 2));
}

/** Ближайшая сторона со стеной или забором и положение вдоль неё. */
function nearestWall(doc: SceneDoc, p: Vec, onlyEdge?: number): { edge: number; along: number } | null {
  let best: { edge: number; along: number; dist: number } | null = null;
  for (let e = 0; e < doc.space.outline.length; e++) {
    if (onlyEdge !== undefined && e !== onlyEdge) continue;
    const t = doc.space.edges[e]?.type;
    if (t !== "wall" && t !== "fence") continue;
    const f = edgeFrame(doc.space, e);
    const rel: Vec = [p[0] - f.a[0], p[1] - f.a[1]];
    const along = Math.max(0, Math.min(f.length, dot(rel, f.dir)));
    const dist = Math.hypot(rel[0] - f.dir[0] * along, rel[1] - f.dir[1] * along);
    if (!best || dist < best.dist) best = { edge: e, along, dist };
  }
  return best;
}

export function placeAt(doc: SceneDoc, catalog: CatalogIndex, item: Item, p: Pointer): Item {
  const geom = catalog.get(item.catalogId);
  if (!geom) return item;
  const h = geom.sizeCm.h * item.scale;
  const x = snapTo(p.x, p.free);
  const z = snapTo(p.z, p.free);

  if (item.mount === "wall") {
    const w = nearestWall(doc, [p.x, p.z], p.wall?.edge);
    if (!w) return { ...item, xCm: x, zCm: z, wallEdge: item.wallEdge ?? 0 };
    const f = edgeFrame(doc.space, w.edge);
    const halfW = (geom.sizeCm.w * item.scale) / 2;
    const halfD = (geom.sizeCm.d * item.scale) / 2;
    const along = Math.max(halfW, Math.min(f.length - halfW, snapTo(w.along, p.free)));
    // Поворот такой, чтобы лицевая сторона (локальная +Z) смотрела внутрь помещения.
    const rotationDeg = normalizeDeg((Math.atan2(-f.inward[0], f.inward[1]) * 180) / Math.PI);
    const ceiling = doc.space.heightCm ?? 400;
    const wantY = p.wall ? p.wall.y - h / 2 : item.wallEdge === null ? defaultWallY(geom) : item.yCm;
    return {
      ...item,
      wallEdge: w.edge,
      rotationDeg,
      xCm: f.a[0] + f.dir[0] * along + f.inward[0] * halfD,
      zCm: f.a[1] + f.dir[1] * along + f.inward[1] * halfD,
      yCm: Math.max(0, Math.min(ceiling - h, snapTo(wantY, p.free))),
    };
  }

  if (item.mount === "ceiling") {
    return { ...item, xCm: x, zCm: z, yCm: doc.space.heightCm === null ? 300 : doc.space.heightCm - h };
  }

  const ground = groundHeightAt(doc.space, x, z);
  if (item.mount === "covering") return { ...item, xCm: x, zCm: z, yCm: ground, supportId: null };

  // Пол или поверхность: самая высокая подходящая опора под точкой.
  const kinds = item.mount === "surface" ? ["tabletop", "platform"] : ["platform"];
  let support: { id: string; y: number } | null = null;
  for (const other of doc.items) {
    if (other.id === item.id) continue;
    const g = catalog.get(other.catalogId);
    if (!g) continue;
    for (const s of supportSurfacesWorld(other, g)) {
      if (kinds.includes(s.kind) && pointInPolygon([x, z], s.foot) && (!support || s.y > support.y)) support = { id: other.id, y: s.y };
    }
  }
  return { ...item, xCm: x, zCm: z, yCm: support ? support.y : ground, supportId: support?.id ?? null };
}
