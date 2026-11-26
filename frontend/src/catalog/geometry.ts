/**
 * Геометрия элементов каталога для проверки размещения (SPEC §11.1).
 * Начальный набор: нужен проверке конфликтов при изменении пространства (TASKS 5.7).
 * На этапе 8 каталог расширяется до 80 элементов, добавляются модели, превью и лицензии.
 */
import { indexCatalog, type CatalogGeom } from "../editor/domain/catalog";

export const CATALOG_GEOM: readonly CatalogGeom[] = [
  {
    id: "table_round_8",
    nameRu: "Стол круглый на 8 персон",
    sizeCm: { w: 180, d: 180, h: 76 },
    mount: "floor",
    colliders: [
      { x: 0, z: 0, w: 180, d: 180, y0: 72, y1: 76 },
      { x: 0, z: 0, w: 20, d: 20, y0: 0, y1: 72 },
    ],
    supportSurfaces: [{ kind: "tabletop", x: 0, z: 0, w: 170, d: 170, y: 76 }],
    scaleMin: 0.8,
    scaleMax: 1.2,
  },
  {
    id: "table_rect_6",
    nameRu: "Стол прямоугольный на 6 персон",
    sizeCm: { w: 180, d: 90, h: 76 },
    mount: "floor",
    colliders: [
      { x: 0, z: 0, w: 180, d: 90, y0: 72, y1: 76 },
      { x: -82, z: -37, w: 6, d: 6, y0: 0, y1: 72 },
      { x: 82, z: -37, w: 6, d: 6, y0: 0, y1: 72 },
      { x: -82, z: 37, w: 6, d: 6, y0: 0, y1: 72 },
      { x: 82, z: 37, w: 6, d: 6, y0: 0, y1: 72 },
    ],
    supportSurfaces: [{ kind: "tabletop", x: 0, z: 0, w: 176, d: 86, y: 76 }],
    scaleMin: 0.8,
    scaleMax: 1.5,
  },
  {
    id: "chair_banquet",
    nameRu: "Стул банкетный",
    sizeCm: { w: 45, d: 50, h: 95 },
    mount: "floor",
    colliders: [
      { x: 0, z: 0, w: 45, d: 50, y0: 0, y1: 47 },
      { x: 0, z: -22.5, w: 45, d: 5, y0: 47, y1: 95 },
    ],
    scaleMin: 1,
    scaleMax: 1,
    seats: 1,
  },
  { id: "rug_round", nameRu: "Ковёр круглый", sizeCm: { w: 300, d: 300, h: 1 }, mount: "covering", scaleMin: 0.5, scaleMax: 2 },
  {
    id: "stage_modular",
    nameRu: "Сцена модульная",
    sizeCm: { w: 400, d: 300, h: 60 },
    mount: "floor",
    supportSurfaces: [{ kind: "platform", x: 0, z: 0, w: 400, d: 300, y: 60 }],
    scaleMin: 0.5,
    scaleMax: 2,
  },
  { id: "chandelier_crystal", nameRu: "Люстра хрустальная", sizeCm: { w: 80, d: 80, h: 120 }, mount: "ceiling", scaleMin: 0.8, scaleMax: 1.5 },
];

export const CATALOG_INDEX = indexCatalog(CATALOG_GEOM);
