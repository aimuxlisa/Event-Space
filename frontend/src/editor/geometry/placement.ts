/**
 * Проверка размещения объекта (SPEC §8). Один валидатор для 2D и 3D.
 *
 * Результат: { valid, code, conflictIds, messageRu }. Порядок проверок задаёт, какая причина
 * показывается первой, если их несколько.
 */
import { collidersOf, type CatalogGeom, type CatalogIndex, type SupportSurface } from "../domain/catalog";
import type { Anchor, Item, Obstacle, SceneDoc, Space } from "../domain/scene";
import { EPS_CM } from "../domain/units";
import { bounds, boundsOverlap, convexInsidePolygon, convexOverlap, distToSegment, dot, obbCorners, pointInPolygon, type Vec } from "./polygon";
import { edgeFrame, groundHeightAt, maxSlopeDeg, obstacleFootprint, outlineVecs } from "./space";

export type PlacementCode =
  | "OUT_OF_SPACE"
  | "OVERLAP"
  | "BLOCKS_DOOR"
  | "ON_OPENING"
  | "ABOVE_CEILING"
  | "NO_SUPPORT"
  | "IN_WATER"
  | "TOO_STEEP"
  | "TOO_LOW"
  | "BAD_DATA";

export interface PlacementResult {
  valid: boolean;
  code: PlacementCode | null;
  conflictIds: string[];
  messageRu: string;
}

const OK: PlacementResult = { valid: true, code: null, conflictIds: [], messageRu: "" };
const fail = (code: PlacementCode, messageRu: string, conflictIds: string[] = []): PlacementResult => ({ valid: false, code, conflictIds, messageRu });

/** Зона перед дверью и аркой, где нельзя ставить мебель (SPEC §8.2). */
export const DOOR_ZONE_DEPTH_CM = 100;
/** Наибольший уклон рельефа под предметом (SPEC §6.8). */
export const MAX_SLOPE_DEG = 15;
/** Гирлянда не ниже этой высоты не мешает людям и предметам (SPEC §8.2). */
export const SPAN_MIN_HEIGHT_CM = 200;
/** Допуск по высоте опоры: предмет стоит на поверхности, а не висит над ней. */
const SUPPORT_EPS_CM = 0.5;

/** Объём предмета в мире: контур на плане и интервал высот. */
export interface Solid {
  foot: Vec[];
  y0: number;
  y1: number;
}

function rotate(x: number, z: number, deg: number): Vec {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x * c - z * s, x * s + z * c];
}

/** Коллайдеры объекта в мировых координатах с учётом поворота и масштаба. */
export function itemSolids(item: Item, geom: CatalogGeom): Solid[] {
  return collidersOf(geom).map((c) => {
    const [ox, oz] = rotate(c.x * item.scale, c.z * item.scale, item.rotationDeg);
    return {
      foot: obbCorners({ cx: item.xCm + ox, cz: item.zCm + oz, hw: (c.w * item.scale) / 2, hd: (c.d * item.scale) / 2, angleDeg: item.rotationDeg }),
      y0: item.yCm + c.y0 * item.scale,
      y1: item.yCm + c.y1 * item.scale,
    };
  });
}

/** Поверхности объекта-опоры в мировых координатах. */
export function supportSurfacesWorld(item: Item, geom: CatalogGeom): Array<{ kind: SupportSurface["kind"]; foot: Vec[]; y: number }> {
  return (geom.supportSurfaces ?? []).map((s) => {
    const [ox, oz] = rotate(s.x * item.scale, s.z * item.scale, item.rotationDeg);
    return {
      kind: s.kind,
      foot: obbCorners({ cx: item.xCm + ox, cz: item.zCm + oz, hw: (s.w * item.scale) / 2, hd: (s.d * item.scale) / 2, angleDeg: item.rotationDeg }),
      y: item.yCm + s.y * item.scale,
    };
  });
}

const solidsOverlap = (a: Solid, b: Solid): boolean =>
  a.y0 < b.y1 - EPS_CM && b.y0 < a.y1 - EPS_CM && boundsOverlap(bounds(a.foot), bounds(b.foot)) && convexOverlap(a.foot, b.foot);

/** Высота препятствия: колонна — до потолка, остальное — по умолчанию для вида. */
function obstacleSolid(o: Obstacle, space: Space): Solid {
  const defaults: Record<Obstacle["kind"], number> = { column: space.heightCm ?? 400, pool: 0, flowerbed: 40, tree: 600, block: 100 };
  const h = o.heightCm ?? defaults[o.kind];
  return { foot: obstacleFootprint(o), y0: o.kind === "pool" ? -300 : 0, y1: o.kind === "pool" ? 0 : h };
}

/** Прямоугольник зоны перед проёмом-проходом, внутри площадки. */
export function doorZone(space: Space, openingIndex: number): Vec[] {
  const o = space.openings[openingIndex]!;
  const f = edgeFrame(space, o.edge);
  const p0: Vec = [f.a[0] + f.dir[0] * o.offsetCm, f.a[1] + f.dir[1] * o.offsetCm];
  const p1: Vec = [p0[0] + f.dir[0] * o.widthCm, p0[1] + f.dir[1] * o.widthCm];
  const p2: Vec = [p1[0] + f.inward[0] * DOOR_ZONE_DEPTH_CM, p1[1] + f.inward[1] * DOOR_ZONE_DEPTH_CM];
  const p3: Vec = [p0[0] + f.inward[0] * DOOR_ZONE_DEPTH_CM, p0[1] + f.inward[1] * DOOR_ZONE_DEPTH_CM];
  return [p0, p1, p2, p3];
}

export interface PlacementContext {
  doc: SceneDoc;
  catalog: CatalogIndex;
}

function nameOf(ctx: PlacementContext, it: Item): string {
  return ctx.catalog.get(it.catalogId)?.nameRu ?? "Объект";
}

/** Точка крепления гирлянды в мире: точка или верх объекта-стойки. */
export function anchorPoint(ctx: PlacementContext, a: Anchor): { x: number; z: number; y: number; ok: boolean } {
  if (a.kind === "point") return { x: a.xCm, z: a.zCm, y: a.yCm, ok: true };
  const it = ctx.doc.items.find((i) => i.id === a.itemId);
  const g = it && ctx.catalog.get(it.catalogId);
  if (!it || !g) return { x: 0, z: 0, y: 0, ok: false };
  return { x: it.xCm, z: it.zCm, y: it.yCm + g.sizeCm.h * it.scale, ok: true };
}

/**
 * Проверить объект `item` (новый или изменённый) против остального документа.
 * Объект с тем же id в документе игнорируется — он заменяется кандидатом.
 */
export function validatePlacement(ctx: PlacementContext, item: Item): PlacementResult {
  const { doc } = ctx;
  const space = doc.space;
  const geom = ctx.catalog.get(item.catalogId);
  // Неизвестная модель: показываем заглушку, но не запрещаем (SPEC §7).
  if (!geom) return OK;
  const name = geom.nameRu;

  // BAD_DATA
  const nums = [item.xCm, item.zCm, item.yCm, item.rotationDeg, item.scale];
  if (!nums.every(Number.isFinite)) return fail("BAD_DATA", "Некорректные числа в положении объекта");
  if (item.mount !== geom.mount) return fail("BAD_DATA", `${name}: неверный способ установки`);
  if (item.scale < geom.scaleMin - 1e-9 || item.scale > geom.scaleMax + 1e-9) {
    return fail("BAD_DATA", `${name}: масштаб от ${Math.round(geom.scaleMin * 100)} до ${Math.round(geom.scaleMax * 100)} %`);
  }

  const outline = outlineVecs(space);
  const others = doc.items.filter((o) => o.id !== item.id);

  if (item.mount === "span") return validateSpan(ctx, item, outline);

  const solids = itemSolids(item, geom);
  const top = Math.max(...solids.map((s) => s.y1));

  // OUT_OF_SPACE
  if (!solids.every((s) => convexInsidePolygon(s.foot, outline))) return fail("OUT_OF_SPACE", `${name} выходит за пределы пространства`);

  // ABOVE_CEILING
  if (space.heightCm !== null && top > space.heightCm + EPS_CM) return fail("ABOVE_CEILING", `${name} выше потолка`);

  // NO_SUPPORT: опора под объектом
  const support = supportCheck(ctx, item, geom, solids, others);
  if (support) return support;

  // TOO_STEEP: уклон рельефа под объектом на земле
  if ((item.mount === "floor" || item.mount === "covering") && item.supportId === null && space.terrain) {
    const foot = solids.flatMap((s) => s.foot);
    if (maxSlopeDeg(space, foot) > MAX_SLOPE_DEG) return fail("TOO_STEEP", `Слишком крутой склон под объектом «${name}» (больше ${MAX_SLOPE_DEG}°)`);
  }

  // Препятствия: бассейн — IN_WATER, остальные — OVERLAP.
  for (const ob of space.obstacles) {
    const os = obstacleSolid(ob, space);
    if (ob.kind === "pool") {
      if ((item.mount === "floor" || item.mount === "covering") && item.supportId === null && solids.some((s) => convexOverlap(s.foot, os.foot))) {
        return fail("IN_WATER", `${name} стоит в бассейне`, [ob.id]);
      }
      continue;
    }
    if (item.mount !== "covering" && solids.some((s) => solidsOverlap(s, os))) return fail("OVERLAP", `${name} пересекается с препятствием`, [ob.id]);
  }

  // ON_OPENING: настенный объект на проёме
  if (item.mount === "wall") {
    const r = wallCheck(ctx, item, geom);
    if (r) return r;
  }

  // BLOCKS_DOOR: мебель в проёме или в зоне 100 см перед дверью и аркой
  if (item.mount === "floor") {
    for (let i = 0; i < space.openings.length; i++) {
      const o = space.openings[i]!;
      if (o.kind === "window") continue;
      const zone = doorZone(space, i);
      if (solids.some((s) => convexOverlap(s.foot, zone))) return fail("BLOCKS_DOOR", `${name} загораживает проход (${o.kind === "door" ? "дверь" : "арку"})`, [o.id]);
    }
  }

  // OVERLAP с другими объектами
  for (const other of others) {
    if (other.mount === "span") continue;
    const og = ctx.catalog.get(other.catalogId);
    if (!og) continue;
    // Предмет и его опора не конфликтуют: он стоит на ней.
    if (other.id === item.supportId || other.supportId === item.id) continue;
    const coverA = item.mount === "covering";
    const coverB = other.mount === "covering";
    if (coverA !== coverB) continue; // ковёр под мебелью разрешён
    const os = itemSolids(other, og);
    const hit = coverA
      ? solids.some((a) => os.some((b) => convexOverlap(a.foot, b.foot)))
      : solids.some((a) => os.some((b) => solidsOverlap(a, b)));
    if (hit) return fail("OVERLAP", `${name} пересекается с объектом «${nameOf(ctx, other)}»`, [other.id]);
  }
  return OK;
}

function supportCheck(ctx: PlacementContext, item: Item, geom: CatalogGeom, solids: Solid[], others: Item[]): PlacementResult | null {
  const space = ctx.doc.space;
  const name = geom.nameRu;
  const base = Math.min(...solids.map((s) => s.y0));
  const top = Math.max(...solids.map((s) => s.y1));

  if (item.mount === "ceiling") {
    if (space.heightCm === null) return fail("NO_SUPPORT", `${name}: на открытой площадке нет потолка`);
    if (Math.abs(top - space.heightCm) > SUPPORT_EPS_CM) return fail("NO_SUPPORT", `${name} должен крепиться к потолку`);
    return null;
  }
  if (item.mount === "wall") return null; // прилегание к стене — в wallCheck

  if (item.supportId !== null) {
    const sup = others.find((o) => o.id === item.supportId);
    const sg = sup && ctx.catalog.get(sup.catalogId);
    if (!sup || !sg) return fail("NO_SUPPORT", `${name}: нет опоры`);
    const kinds = item.mount === "surface" ? ["tabletop", "platform"] : item.mount === "floor" ? ["platform"] : [];
    const surfaces = supportSurfacesWorld(sup, sg).filter((s) => kinds.includes(s.kind));
    const fits = surfaces.some((s) => Math.abs(s.y - base) <= SUPPORT_EPS_CM && solids.every((so) => convexInsidePolygon(so.foot, s.foot)));
    return fits ? null : fail("NO_SUPPORT", `${name} не стоит на поверхности объекта «${sg.nameRu}»`, [sup.id]);
  }
  if (item.mount === "surface") return fail("NO_SUPPORT", `${name}: нужна опора`);

  // На полу или земле: основание на высоте опоры в точке привязки.
  const ground = groundHeightAt(space, item.xCm, item.zCm);
  if (Math.abs(base - ground) > SUPPORT_EPS_CM) return fail("NO_SUPPORT", base > ground ? `${name} висит в воздухе` : `${name} уходит под пол`);
  return null;
}

function wallCheck(ctx: PlacementContext, item: Item, geom: CatalogGeom): PlacementResult | null {
  const space = ctx.doc.space;
  const name = geom.nameRu;
  const e = item.wallEdge!;
  const edgeType = space.edges[e]?.type;
  if (edgeType !== "wall" && edgeType !== "fence") return fail("NO_SUPPORT", `${name}: здесь нет стены или ограды`);
  const f = edgeFrame(space, e);
  // Лицевая сторона смотрит внутрь, задняя — на линии стены.
  const fwd = rotate(0, 1, item.rotationDeg);
  if (dot(fwd, f.inward) < 0.999) return fail("BAD_DATA", `${name} повёрнут не лицом в помещение`);
  const halfD = (geom.sizeCm.d * item.scale) / 2;
  const back: Vec = [item.xCm - fwd[0] * halfD, item.zCm - fwd[1] * halfD];
  const b: Vec = [f.a[0] + f.dir[0] * f.length, f.a[1] + f.dir[1] * f.length];
  if (distToSegment(back, f.a, b) > SUPPORT_EPS_CM) return fail("NO_SUPPORT", `${name} не прилегает к стене`);
  if (item.yCm < -EPS_CM) return fail("BAD_DATA", `${name} ниже пола`);

  // Положение вдоль стены и проёмы на ней.
  const along = dot([back[0] - f.a[0], back[1] - f.a[1]], f.dir);
  const halfW = (geom.sizeCm.w * item.scale) / 2;
  const [s0, s1] = [along - halfW, along + halfW];
  const [y0, y1] = [item.yCm, item.yCm + geom.sizeCm.h * item.scale];
  for (const o of space.openings) {
    if (o.edge !== e) continue;
    if (o.kind === "window" && geom.allowOnWindow) continue;
    const alongHit = s0 < o.offsetCm + o.widthCm - EPS_CM && o.offsetCm < s1 - EPS_CM;
    const heightHit = y0 < o.sillCm + o.heightCm - EPS_CM && o.sillCm < y1 - EPS_CM;
    if (alongHit && heightHit) return fail("ON_OPENING", `${name} нельзя вешать на ${o.kind === "window" ? "окно" : o.kind === "door" ? "дверь" : "арку"}`, [o.id]);
  }
  return null;
}

function validateSpan(ctx: PlacementContext, item: Item, outline: Vec[]): PlacementResult {
  const name = ctx.catalog.get(item.catalogId)?.nameRu ?? "Гирлянда";
  const span = item.span;
  if (!span) return fail("BAD_DATA", `${name}: не заданы точки крепления`);
  const ends = [anchorPoint(ctx, span.a), anchorPoint(ctx, span.b)];
  if (ends.some((p) => !p.ok)) return fail("NO_SUPPORT", `${name}: нет объекта для крепления`);
  for (const p of ends) {
    if (!pointInPolygon([p.x, p.z], outline)) return fail("OUT_OF_SPACE", `${name}: точка крепления за пределами пространства`);
    const ceiling = ctx.doc.space.heightCm;
    if (ceiling !== null && p.y > ceiling + EPS_CM) return fail("ABOVE_CEILING", `${name}: точка крепления выше потолка`);
  }
  const lowest = Math.min(ends[0]!.y, ends[1]!.y) - span.sagCm;
  if (lowest < SPAN_MIN_HEIGHT_CM - EPS_CM) return fail("TOO_LOW", `${name} провисает ниже ${SPAN_MIN_HEIGHT_CM / 100} м — о неё будут задевать`);
  return OK;
}

/** Проверить все объекты документа: после изменения пространства (SPEC §5.7, AC-10). */
export function validateAllItems(ctx: PlacementContext): Map<string, PlacementResult> {
  const out = new Map<string, PlacementResult>();
  for (const it of ctx.doc.items) {
    const r = validatePlacement(ctx, it);
    if (!r.valid) out.set(it.id, r);
  }
  return out;
}
