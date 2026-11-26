/**
 * Документ сцены (SPEC §7). Тот же набор правил реализован на сервере
 * (backend/app/modules/projects/scene_schema.py); согласие проверяется общими примерами
 * из shared/fixtures/scene (TASKS 4.1). Меняя правило здесь, поменяйте его и там.
 *
 * Схема проверяет структуру и ссылки. Геометрию (контур, столкновения) проверяет
 * editor/geometry — она нужна только редактору.
 */
import { z } from "zod";

export const SCHEMA_VERSION = 1;

export const LIMITS = {
  coordMin: -1000,
  coordMax: 11000,
  sideMin: 100,
  sideMax: 10_000,
  heightMin: 220,
  heightMax: 1500,
  outlineMin: 3,
  outlineMax: 32,
  openingsMax: 64,
  obstaclesMax: 100,
  itemsMax: 500,
  layersMax: 20,
  groupsMax: 200,
  guestsMax: 2000,
  terrainMin: -200,
  terrainMax: 200,
  terrainStep: 100,
  idMax: 64,
  docBytesMax: 2 * 1024 * 1024,
} as const;

export const SPACE_TYPES = [
  "room",
  "studio",
  "yard",
  "garden",
  "terrace",
  "roof",
  "banquet_hall",
  "restaurant",
  "hotel_lobby",
  "conference_hall",
  "office",
  "beach",
  "park",
  "pavilion",
  "custom",
] as const;
export const EDGE_TYPES = ["wall", "fence", "hedge", "open"] as const;
export const OPENING_KINDS = ["door", "window", "arch"] as const;
export const OBSTACLE_KINDS = ["column", "pool", "flowerbed", "tree", "block"] as const;
export const MOUNTS = ["floor", "wall", "ceiling", "surface", "covering", "span"] as const;
export const SEATING = ["banquet", "buffet", "theater", "conference", "dance", "none"] as const;
export const TIME_PRESETS = ["morning", "day", "evening", "night", "custom"] as const;

/** Пределы размеров проёмов, см (SPEC §5.3). Арка — проход без двери. */
export const OPENING_LIMITS = {
  door: { width: [60, 400], height: [190, 400], sill: [0, 0] },
  window: { width: [30, 600], height: [30, 400], sill: [0, 200] },
  arch: { width: [60, 600], height: [190, 600], sill: [0, 0] },
} as const;

/** Пределы препятствий, см. Колонна 10–300 (SPEC §5.3), остальные до размеров площадки. */
export const OBSTACLE_LIMITS = {
  column: [10, 300],
  pool: [50, 5000],
  flowerbed: [20, 5000],
  tree: [20, 2000],
  block: [10, 5000],
} as const;

const id = z.string().regex(/^[A-Za-z0-9_-]+$/, "Недопустимые символы в идентификаторе").min(1).max(LIMITS.idMax);
const coord = z.number().finite().min(LIMITS.coordMin).max(LIMITS.coordMax);
const intCm = (min: number, max: number) => z.number().int().min(min).max(max);
const materialId = z.string().min(1).max(64);

export const pointSchema = z.tuple([intCm(0, LIMITS.sideMax), intCm(0, LIMITS.sideMax)]);

export const edgeSchema = z.strictObject({ type: z.enum(EDGE_TYPES), materialId: materialId.nullable() });

export const openingSchema = z.strictObject({
  id,
  kind: z.enum(OPENING_KINDS),
  edge: z.number().int().min(0).max(LIMITS.outlineMax - 1),
  offsetCm: intCm(0, LIMITS.sideMax),
  widthCm: intCm(30, 600),
  heightCm: intCm(30, 600),
  sillCm: intCm(0, 200),
});

export const obstacleSchema = z.strictObject({
  id,
  kind: z.enum(OBSTACLE_KINDS),
  shape: z.enum(["rect", "round"]),
  xCm: coord,
  zCm: coord,
  widthCm: intCm(10, 5000),
  depthCm: intCm(10, 5000),
  heightCm: intCm(1, 1500).nullable(),
  rotationDeg: z.number().finite().min(0).lt(360),
});

export const terrainSchema = z.strictObject({
  stepCm: z.literal(LIMITS.terrainStep),
  heights: z
    .array(z.array(intCm(LIMITS.terrainMin, LIMITS.terrainMax)).min(2).max(101))
    .min(2)
    .max(101),
});

const anchorSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("point"), xCm: coord, zCm: coord, yCm: z.number().finite().min(0).max(LIMITS.heightMax) }),
  z.strictObject({ kind: z.literal("item"), itemId: id }),
]);

export const spanSchema = z.strictObject({ a: anchorSchema, b: anchorSchema, sagCm: z.number().finite().min(0).max(300) });

export const lightSchema = z.strictObject({
  on: z.boolean(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  intensity: z.number().finite().min(0).max(10),
});

export const itemSchema = z.strictObject({
  id,
  catalogId: z.string().min(1).max(80),
  assetVersion: z.number().int().min(1),
  xCm: coord,
  zCm: coord,
  yCm: z.number().finite().min(-300).max(LIMITS.heightMax),
  rotationDeg: z.number().finite().min(0).lt(360),
  scale: z.number().finite().min(0.1).max(5),
  mount: z.enum(MOUNTS),
  supportId: id.nullable(),
  wallEdge: z.number().int().min(0).max(LIMITS.outlineMax - 1).nullable(),
  materials: z.record(z.string().min(1).max(32), materialId).refine((m) => Object.keys(m).length <= 16, "Не больше 16 материалов"),
  layerId: id,
  groupId: id.nullable(),
  light: lightSchema.nullable(),
  span: spanSchema.nullable(),
});

export const layerSchema = z.strictObject({ id, name: z.string().trim().min(1).max(40), visible: z.boolean(), locked: z.boolean() });
export const groupSchema = z.strictObject({ id, name: z.string().trim().min(1).max(40) });

export const spaceSchema = z.strictObject({
  kind: z.enum(["indoor", "outdoor"]),
  type: z.enum(SPACE_TYPES),
  outline: z.array(pointSchema).min(LIMITS.outlineMin).max(LIMITS.outlineMax),
  heightCm: intCm(LIMITS.heightMin, LIMITS.heightMax).nullable(),
  edges: z.array(edgeSchema).min(LIMITS.outlineMin).max(LIMITS.outlineMax),
  floor: z.strictObject({ materialId }),
  openings: z.array(openingSchema).max(LIMITS.openingsMax),
  obstacles: z.array(obstacleSchema).max(LIMITS.obstaclesMax),
  terrain: terrainSchema.nullable(),
});

export const sceneSchema = z
  .strictObject({
    schemaVersion: z.literal(SCHEMA_VERSION),
    space: spaceSchema,
    items: z.array(itemSchema).max(LIMITS.itemsMax),
    layers: z.array(layerSchema).min(1).max(LIMITS.layersMax),
    groups: z.array(groupSchema).max(LIMITS.groupsMax),
    environment: z.strictObject({ timeOfDay: z.number().finite().min(0).max(24), preset: z.enum(TIME_PRESETS) }),
    event: z.strictObject({ guests: z.number().int().min(1).max(LIMITS.guestsMax).nullable(), seating: z.enum(SEATING) }),
  })
  .superRefine((doc, ctx) => {
    for (const issue of referenceIssues(doc)) ctx.addIssue({ code: "custom", path: issue.path, message: issue.message });
  });

export type Point = z.infer<typeof pointSchema>;
export type Edge = z.infer<typeof edgeSchema>;
export type EdgeType = (typeof EDGE_TYPES)[number];
export type Opening = z.infer<typeof openingSchema>;
export type Obstacle = z.infer<typeof obstacleSchema>;
export type Terrain = z.infer<typeof terrainSchema>;
export type Anchor = z.infer<typeof anchorSchema>;
export type Span = z.infer<typeof spanSchema>;
export type Item = z.infer<typeof itemSchema>;
export type Mount = (typeof MOUNTS)[number];
export type Layer = z.infer<typeof layerSchema>;
export type Space = z.infer<typeof spaceSchema>;
export type SceneDoc = z.infer<typeof sceneSchema>;

export interface RefIssue {
  path: Array<string | number>;
  message: string;
}

/**
 * Проверки, которые схема полей не выражает: согласованность и ссылки.
 * Порядок и смысл совпадают с _reference_issues на сервере.
 */
export function referenceIssues(doc: Omit<SceneDoc, never>): RefIssue[] {
  const out: RefIssue[] = [];
  const s = doc.space;
  const n = s.outline.length;

  if (s.edges.length !== n) out.push({ path: ["space", "edges"], message: "Число границ должно совпадать с числом вершин контура" });
  if (s.kind === "indoor" && s.heightCm === null) out.push({ path: ["space", "heightCm"], message: "У помещения должна быть высота" });
  if (s.kind === "outdoor" && s.heightCm !== null) out.push({ path: ["space", "heightCm"], message: "У открытой площадки нет потолка" });
  if (s.kind === "indoor" && s.terrain !== null) out.push({ path: ["space", "terrain"], message: "Рельеф бывает только у открытой площадки" });
  if (s.terrain) {
    const width = s.terrain.heights[0]?.length ?? 0;
    if (s.terrain.heights.some((row) => row.length !== width)) out.push({ path: ["space", "terrain", "heights"], message: "Строки рельефа разной длины" });
  }

  s.openings.forEach((o, i) => {
    if (o.edge >= n) out.push({ path: ["space", "openings", i, "edge"], message: "Проём ссылается на несуществующую границу" });
  });

  const seen = new Set<string>();
  const dup = (value: string, path: Array<string | number>) => {
    if (seen.has(value)) out.push({ path, message: `Идентификатор ${value} повторяется` });
    seen.add(value);
  };
  s.openings.forEach((o, i) => dup(o.id, ["space", "openings", i, "id"]));
  s.obstacles.forEach((o, i) => dup(o.id, ["space", "obstacles", i, "id"]));
  doc.items.forEach((it, i) => dup(it.id, ["items", i, "id"]));
  doc.layers.forEach((l, i) => dup(l.id, ["layers", i, "id"]));
  doc.groups.forEach((g, i) => dup(g.id, ["groups", i, "id"]));

  const layers = new Set(doc.layers.map((l) => l.id));
  const groups = new Set(doc.groups.map((g) => g.id));
  const items = new Map(doc.items.map((it) => [it.id, it]));
  doc.items.forEach((it, i) => {
    if (!layers.has(it.layerId)) out.push({ path: ["items", i, "layerId"], message: "Нет такого слоя" });
    if (it.groupId !== null && !groups.has(it.groupId)) out.push({ path: ["items", i, "groupId"], message: "Нет такой группы" });
    if (it.supportId !== null) {
      if (it.supportId === it.id) out.push({ path: ["items", i, "supportId"], message: "Объект не может стоять сам на себе" });
      else if (!items.has(it.supportId)) out.push({ path: ["items", i, "supportId"], message: "Нет объекта-опоры" });
    }
    if (it.mount === "surface" && it.supportId === null) out.push({ path: ["items", i, "supportId"], message: "Предмету на поверхности нужна опора" });
    if (it.mount === "wall" && (it.wallEdge === null || it.wallEdge >= n)) out.push({ path: ["items", i, "wallEdge"], message: "Настенному предмету нужна стена" });
    if (it.mount !== "wall" && it.wallEdge !== null) out.push({ path: ["items", i, "wallEdge"], message: "Стена указывается только у настенных предметов" });
    if ((it.mount === "span") !== (it.span !== null)) out.push({ path: ["items", i, "span"], message: "Точки крепления есть только у гирлянд" });
    const span = it.span;
    if (span) {
      (["a", "b"] as const).forEach((end) => {
        const a = span[end];
        if (a.kind === "item" && (a.itemId === it.id || !items.has(a.itemId)))
          out.push({ path: ["items", i, "span", end, "itemId"], message: "Нет объекта для крепления" });
      });
    }
  });

  // Опоры не должны образовывать цикл: A на B, B на A.
  doc.items.forEach((it, i) => {
    const visited = new Set<string>([it.id]);
    let cur = it.supportId ? items.get(it.supportId) : undefined;
    while (cur) {
      if (visited.has(cur.id)) {
        out.push({ path: ["items", i, "supportId"], message: "Опоры образуют цикл" });
        break;
      }
      visited.add(cur.id);
      cur = cur.supportId ? items.get(cur.supportId) : undefined;
    }
  });
  return out;
}

export type ParseResult = { ok: true; doc: SceneDoc } | { ok: false; issues: Array<{ path: string; message: string }> };

/** Разбор документа с понятными ошибками; размер проверяется до разбора. */
export function parseScene(input: unknown, rawBytes?: number): ParseResult {
  if (rawBytes !== undefined && rawBytes > LIMITS.docBytesMax) return { ok: false, issues: [{ path: "", message: "Документ больше 2 МБ" }] };
  const r = sceneSchema.safeParse(input);
  if (r.success) return { ok: true, doc: r.data };
  return { ok: false, issues: r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) };
}

/** Пустое пространство с одним слоем — основа для опроса (этап 5) и тестов. */
export function emptyScene(space: Space): SceneDoc {
  return {
    schemaVersion: SCHEMA_VERSION,
    space,
    items: [],
    layers: [{ id: "main", name: "Основной", visible: true, locked: false }],
    groups: [],
    environment: { timeOfDay: 13, preset: "day" },
    event: { guests: null, seating: "none" },
  };
}
