/** Типы каталога декора (SPEC §11.1). */
import type { CatalogGeom } from "../editor/domain/catalog";

export type Vec3 = [number, number, number];
export interface Part {
  shape: "box" | "cyl" | "cone" | "sphere" | "torus";
  /** box: [ширина, высота, глубина]; cyl и cone: [радиус низа, высота, радиус верха]; sphere: [радиус,…]; torus: [радиус, толщина]. */
  size: Vec3;
  /** Центр детали, см. */
  at: Vec3;
  color: string;
  /** Слот цвета, который пользователь может менять. */
  slot?: string;
  glow?: boolean;
  metal?: boolean;
}

export const CATEGORIES = ["Мебель", "Декорации", "Цветы", "Освещение", "Текстиль", "Покрытия", "Природа", "Сцены", "Аксессуары"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface CatalogEntry extends CatalogGeom {
  category: Category;
  parts: Part[];
  /** Названия слотов цвета. */
  slots?: Record<string, string>;
  light?: { y: number; color: string; intensity: number; distance: number };
  /** Готовая 3D-модель вместо форм из примитивов. */
  model?: { url: string; preview: string; offset: number[] };
}
