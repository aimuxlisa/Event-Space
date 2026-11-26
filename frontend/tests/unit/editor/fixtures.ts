/** Технический каталог и пространства для тестов геометрии. Не ассортимент приложения. */
import { indexCatalog, type CatalogGeom } from "../../../src/editor/domain/catalog";
import { emptyScene, type Item, type SceneDoc, type Space } from "../../../src/editor/domain/scene";

export const CATALOG: CatalogGeom[] = [
  {
    id: "table_round_8",
    nameRu: "Стол круглый на 8",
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
  { id: "vase_small", nameRu: "Ваза", sizeCm: { w: 15, d: 15, h: 30 }, mount: "surface", scaleMin: 0.5, scaleMax: 2 },
  { id: "mirror_wall", nameRu: "Зеркало", sizeCm: { w: 80, d: 4, h: 120 }, mount: "wall", scaleMin: 1, scaleMax: 1 },
  { id: "curtain", nameRu: "Штора", sizeCm: { w: 150, d: 10, h: 280 }, mount: "wall", scaleMin: 1, scaleMax: 1, allowOnWindow: true },
  { id: "chandelier", nameRu: "Люстра", sizeCm: { w: 80, d: 80, h: 120 }, mount: "ceiling", scaleMin: 0.8, scaleMax: 1.5 },
  { id: "rug_round", nameRu: "Ковёр", sizeCm: { w: 300, d: 300, h: 1 }, mount: "covering", scaleMin: 0.5, scaleMax: 2 },
  {
    id: "stage",
    nameRu: "Сцена",
    sizeCm: { w: 400, d: 300, h: 60 },
    mount: "floor",
    supportSurfaces: [{ kind: "platform", x: 0, z: 0, w: 400, d: 300, y: 60 }],
    scaleMin: 1,
    scaleMax: 1,
  },
  { id: "garland_lights", nameRu: "Гирлянда", sizeCm: { w: 1, d: 1, h: 1 }, mount: "span", scaleMin: 1, scaleMax: 1 },
  { id: "arch_flower", nameRu: "Арка цветочная", sizeCm: { w: 200, d: 60, h: 240 }, mount: "floor", scaleMin: 0.8, scaleMax: 1.2 },
  { id: "sofa", nameRu: "Диван", sizeCm: { w: 200, d: 90, h: 85 }, mount: "floor", scaleMin: 1, scaleMax: 1 },
];
export const CAT = indexCatalog(CATALOG);

const walls = (n: number) => Array.from({ length: n }, () => ({ type: "wall" as const, materialId: null }));

/** Зал 24 × 16 м, высота 4,5 м; дверь на северной стене, окно на восточной, колонна. */
export const HALL: Space = {
  kind: "indoor",
  type: "banquet_hall",
  outline: [
    [0, 0],
    [2400, 0],
    [2400, 1600],
    [0, 1600],
  ],
  heightCm: 450,
  edges: walls(4),
  floor: { materialId: "parquet_oak" },
  openings: [
    { id: "door", kind: "door", edge: 0, offsetCm: 300, widthCm: 180, heightCm: 250, sillCm: 0 },
    { id: "win", kind: "window", edge: 1, offsetCm: 400, widthCm: 200, heightCm: 180, sillCm: 90 },
  ],
  obstacles: [{ id: "col", kind: "column", shape: "round", xCm: 600, zCm: 800, widthCm: 40, depthCm: 40, heightCm: null, rotationDeg: 0 }],
  terrain: null,
};

/** Г-образная комната 6 × 5 м с вырезом 3 × 2 м в правом нижнем углу. */
export const L_ROOM: Space = {
  kind: "indoor",
  type: "room",
  outline: [
    [0, 0],
    [600, 0],
    [600, 300],
    [300, 300],
    [300, 500],
    [0, 500],
  ],
  heightCm: 270,
  edges: walls(6),
  floor: { materialId: "laminate_light" },
  openings: [],
  obstacles: [],
  terrain: null,
};

export const YARD: Space = {
  kind: "outdoor",
  type: "yard",
  outline: [
    [0, 0],
    [1500, 0],
    [1500, 1000],
    [0, 1000],
  ],
  heightCm: null,
  edges: [
    { type: "fence", materialId: null },
    { type: "hedge", materialId: null },
    { type: "open", materialId: null },
    { type: "fence", materialId: null },
  ],
  floor: { materialId: "grass" },
  openings: [{ id: "gate", kind: "arch", edge: 0, offsetCm: 600, widthCm: 200, heightCm: 220, sillCm: 0 }],
  obstacles: [{ id: "pool", kind: "pool", shape: "rect", xCm: 700, zCm: 700, widthCm: 400, depthCm: 300, heightCm: null, rotationDeg: 0 }],
  // Восточная половина участка поднимается на 60 см на каждые 100 см — круче 15°.
  terrain: {
    stepCm: 100,
    heights: Array.from({ length: 11 }, () => Array.from({ length: 16 }, (_, c) => (c >= 12 ? Math.min(200, (c - 11) * 60) : 0))),
  },
};

export function item(id: string, catalogId: string, x: number, z: number, extra: Partial<Item> = {}): Item {
  const g = CAT.get(catalogId)!;
  return {
    id,
    catalogId,
    assetVersion: 1,
    xCm: x,
    zCm: z,
    yCm: 0,
    rotationDeg: 0,
    scale: 1,
    mount: g.mount,
    supportId: null,
    wallEdge: null,
    materials: {},
    layerId: "main",
    groupId: null,
    light: null,
    span: null,
    ...extra,
  };
}

export function scene(space: Space, items: Item[] = []): SceneDoc {
  return { ...emptyScene(space), items };
}
