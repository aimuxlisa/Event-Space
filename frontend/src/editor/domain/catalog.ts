/**
 * Геометрическая часть карточки каталога (SPEC §11.1) — то, что нужно проверке размещения.
 * Полная карточка (модели, превью, лицензии) появится на этапе 8 и расширит этот тип.
 *
 * Локальные оси предмета: X — вправо, Z — вперёд (лицом в комнату), Y — вверх.
 * Точка привязки (xCm, zCm, yCm объекта) — центр основания. Задняя сторона — z = −depth/2;
 * настенный предмет прилегает к стене задней стороной.
 */
import type { Mount } from "./scene";

/** Коллайдер — прямоугольный объём в локальных координатах, см. x, z — центр на плане. */
export interface ColliderBox {
  x: number;
  z: number;
  w: number;
  d: number;
  y0: number;
  y1: number;
}

/** Поверхность, на которую можно ставить другие предметы. */
export interface SupportSurface {
  /** tabletop — для мелких предметов (mount: surface); platform — сцена и настил, на них можно ставить и мебель. */
  kind: "tabletop" | "platform";
  x: number;
  z: number;
  w: number;
  d: number;
  /** Высота поверхности над основанием, см. */
  y: number;
}

export interface CatalogGeom {
  id: string;
  nameRu: string;
  sizeCm: { w: number; d: number; h: number };
  mount: Mount;
  /** Составные коллайдеры; если не заданы — весь габаритный объём. */
  colliders?: ColliderBox[];
  supportSurfaces?: SupportSurface[];
  scaleMin: number;
  scaleMax: number;
  /** Можно вешать на окно (шторы, карнизы). */
  allowOnWindow?: boolean;
  /** Посадочных мест (стулья, скамьи) — для расчётов. */
  seats?: number;
}

export type CatalogIndex = ReadonlyMap<string, CatalogGeom>;

export const indexCatalog = (entries: readonly CatalogGeom[]): CatalogIndex => new Map(entries.map((e) => [e.id, e]));

export function collidersOf(g: CatalogGeom): ColliderBox[] {
  return g.colliders && g.colliders.length
    ? g.colliders
    : [{ x: 0, z: 0, w: g.sizeCm.w, d: g.sizeCm.d, y0: 0, y1: g.sizeCm.h }];
}
