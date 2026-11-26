/**
 * Черновик опроса и сборка пространства из ответов (SPEC §5). Чистые функции — тестируются без интерфейса.
 */
import type { EventType } from "../../api/projects";
import { emptyScene, LIMITS, sceneSchema, type EdgeType, type Obstacle, type Opening, type SceneDoc, type Space, type Terrain } from "../../editor/domain/scene";
import { circlePolygon, signedArea, type Vec } from "../../editor/geometry/polygon";
import { edgeLength, validateSpace, type SpaceIssue } from "../../editor/geometry/space";
import { EVENTS, OBSTACLE_DEFAULTS, OPENING_DEFAULTS, placeOf, type Seating, type ShapeKind, type SpaceType } from "./options";

export type SizePreset = "s" | "m" | "l" | "custom";
export type SlopeDir = "none" | "north" | "south" | "west" | "east";

export interface Draft {
  step: number;
  placeType: SpaceType | null;
  eventType: EventType | null;
  shape: ShapeKind;
  sizePreset: SizePreset;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  /** Г-образная: вырез в правом нижнем углу. */
  cutWidthCm: number;
  cutDepthCm: number;
  diameterCm: number;
  /** Многоугольник по точкам, см. */
  points: Array<[number, number]>;
  floorMaterial: string;
  wallMaterial: string;
  boundary: EdgeType;
  /** Отдельный тип для стороны: номер стороны → тип. */
  edgeOverrides: Record<number, EdgeType>;
  openings: Opening[];
  obstacles: Obstacle[];
  /** Перепад высот участка (TASKS 5.8): куда поднимается земля и на сколько. */
  slopeDir: SlopeDir;
  slopeCm: number;
  guests: number | null;
  seating: Seating;
  eventDate: string | null;
  name: string;
}

export const TOTAL_STEPS = 8;

export function defaultDraft(): Draft {
  return {
    step: 1,
    placeType: null,
    eventType: null,
    shape: "rect",
    sizePreset: "m",
    widthCm: 1000,
    depthCm: 1500,
    heightCm: 300,
    cutWidthCm: 300,
    cutDepthCm: 300,
    diameterCm: 1000,
    points: [
      [0, 0],
      [800, 0],
      [1000, 600],
      [0, 600],
    ],
    floorMaterial: "laminate_light",
    wallMaterial: "paint_white",
    boundary: "wall",
    edgeOverrides: {},
    openings: [],
    obstacles: [],
    slopeDir: "none",
    slopeCm: 0,
    guests: null,
    seating: "none",
    eventDate: null,
    name: "",
  };
}

/** Выбор места подставляет размеры, высоту, пол и границы по умолчанию для этого места. */
export function applyPlace(d: Draft, placeType: SpaceType): Draft {
  const p = placeOf(placeType);
  const [w, dep] = p.presets[d.sizePreset === "custom" ? "m" : d.sizePreset];
  return {
    ...d,
    placeType,
    widthCm: d.sizePreset === "custom" ? d.widthCm : w,
    depthCm: d.sizePreset === "custom" ? d.depthCm : dep,
    heightCm: p.heightCm ?? d.heightCm,
    floorMaterial: p.floor,
    boundary: p.boundary,
    edgeOverrides: {},
    // Бассейн и дерево — только на улице; окна — только в помещении.
    obstacles: d.obstacles.filter((o) => p.kind === "outdoor" || !OBSTACLE_DEFAULTS[o.kind].outdoorOnly),
    openings: d.openings.filter((o) => p.kind === "indoor" || o.kind !== "window"),
    slopeDir: p.kind === "outdoor" ? d.slopeDir : "none",
  };
}

export function applyEvent(d: Draft, eventType: EventType): Draft {
  const seating = EVENTS.find((e) => e.value === eventType)?.seating ?? d.seating;
  return { ...d, eventType, seating };
}

export function applyPreset(d: Draft, preset: SizePreset): Draft {
  if (preset === "custom" || !d.placeType) return { ...d, sizePreset: preset };
  const [w, dep] = placeOf(d.placeType).presets[preset];
  return { ...d, sizePreset: preset, widthCm: w, depthCm: dep };
}

export const isOutdoor = (d: Draft): boolean => (d.placeType ? placeOf(d.placeType).kind === "outdoor" : false);

/** Контур по форме и размерам; обход всегда с положительной площадью (как в шаблонах). */
export function buildOutline(d: Draft): Array<[number, number]> {
  let pts: Array<[number, number]>;
  const w = d.widthCm;
  const dep = d.depthCm;
  switch (d.shape) {
    case "rect":
      pts = [
        [0, 0],
        [w, 0],
        [w, dep],
        [0, dep],
      ];
      break;
    case "l": {
      const cw = Math.min(d.cutWidthCm, w);
      const cd = Math.min(d.cutDepthCm, dep);
      pts = [
        [0, 0],
        [w, 0],
        [w, dep - cd],
        [w - cw, dep - cd],
        [w - cw, dep],
        [0, dep],
      ];
      break;
    }
    case "circle": {
      const r = d.diameterCm / 2;
      pts = circlePolygon(r, r, r, 32).map(([x, z]) => [Math.round(x), Math.round(z)] as [number, number]);
      break;
    }
    case "polygon":
      pts = d.points.map(([x, z]) => [Math.round(x), Math.round(z)] as [number, number]);
      break;
  }
  // Сдвиг к началу координат: левый верхний угол рамки — (0, 0) (SPEC §6.2).
  const minX = Math.min(...pts.map((p) => p[0]));
  const minZ = Math.min(...pts.map((p) => p[1]));
  pts = pts.map(([x, z]) => [x - minX, z - minZ]);
  if (signedArea(pts as Vec[]) < 0) pts.reverse();
  return pts;
}

/** Сетка высот: земля равномерно поднимается к выбранной стороне на slopeCm. */
export function buildTerrain(outline: Array<[number, number]>, dir: SlopeDir, slopeCm: number): Terrain | null {
  if (dir === "none" || slopeCm === 0) return null;
  const step = LIMITS.terrainStep;
  const maxX = Math.max(...outline.map((p) => p[0]));
  const maxZ = Math.max(...outline.map((p) => p[1]));
  const cols = Math.ceil(maxX / step) + 1;
  const rows = Math.ceil(maxZ / step) + 1;
  if (cols > 101 || rows > 101) return null;
  const heights = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => {
      const tx = cols > 1 ? c / (cols - 1) : 0;
      const tz = rows > 1 ? r / (rows - 1) : 0;
      const t = dir === "north" ? 1 - tz : dir === "south" ? tz : dir === "west" ? 1 - tx : tx;
      return Math.round(t * slopeCm);
    }),
  );
  return { stepCm: step, heights };
}

export function buildSpace(d: Draft): Space {
  if (!d.placeType) throw new Error("Не выбран тип места");
  const place = placeOf(d.placeType);
  const outdoor = place.kind === "outdoor";
  const outline = buildOutline(d);
  const edges = outline.map((_, i) => {
    const type: EdgeType = d.edgeOverrides[i] ?? (outdoor ? d.boundary : "wall");
    const materialId = type === "wall" ? d.wallMaterial : type === "fence" ? "fence_wood" : null;
    return { type, materialId };
  });
  return {
    kind: place.kind,
    type: d.placeType,
    outline,
    heightCm: outdoor ? null : d.heightCm,
    edges,
    floor: { materialId: d.floorMaterial },
    openings: d.openings.filter((o) => o.edge < outline.length),
    obstacles: d.obstacles,
    terrain: outdoor ? buildTerrain(outline, d.slopeDir, d.slopeCm) : null,
  };
}

export function buildScene(d: Draft): SceneDoc {
  const doc = emptyScene(buildSpace(d));
  return { ...doc, event: { guests: d.guests, seating: d.seating } };
}

export function defaultProjectName(d: Draft): string {
  const place = d.placeType ? placeOf(d.placeType).label : "Пространство";
  const ev = EVENTS.find((e) => e.value === d.eventType);
  return ev && d.eventType !== "decor_only" && d.eventType !== "custom" ? `${ev.label} — ${place.toLowerCase()}` : place;
}

export interface StepCheck {
  ok: boolean;
  message?: string;
  issues?: SpaceIssue[];
}

/** Можно ли идти дальше. Обязательны только тип места (шаг 1) и размеры (шаг 4), SPEC §5.1. */
export function checkStep(d: Draft, step: number): StepCheck {
  if (step === 1 && !d.placeType) return { ok: false, message: "Выберите, что за место" };
  if (step >= 3 && step <= 7 && d.placeType) {
    let space: Space;
    try {
      space = buildSpace(d);
    } catch {
      return { ok: false, message: "Не удалось построить пространство" };
    }
    const relevant = validateSpace(space).filter((i) => {
      if (step <= 4) return i.path === "space.outline" || i.path.startsWith("space.outline.");
      if (step === 7) return true;
      return i.path === "space.outline" || i.path.startsWith("space.outline.");
    });
    if (relevant.length) return { ok: false, message: relevant[0]!.message, issues: relevant };
    if (step === 4 && d.shape === "l" && (d.cutWidthCm >= d.widthCm || d.cutDepthCm >= d.depthCm)) {
      return { ok: false, message: "Вырез должен быть меньше самого пространства" };
    }
  }
  if (step === 8 && !d.name.trim()) return { ok: false, message: "Введите название проекта" };
  return { ok: true };
}

/** Итоговая проверка перед созданием: геометрия и схема. */
export function finalCheck(d: Draft): { ok: true; scene: SceneDoc } | { ok: false; message: string } {
  if (!d.placeType) return { ok: false, message: "Выберите, что за место" };
  const scene = buildScene(d);
  const issue = validateSpace(scene.space)[0];
  if (issue) return { ok: false, message: issue.message };
  const parsed = sceneSchema.safeParse(scene);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Некорректные данные" };
  return { ok: true, scene };
}

let seq = 0;
export function newId(prefix: string): string {
  seq += 1;
  return `${prefix}${Date.now().toString(36)}${seq.toString(36)}`;
}

export function newOpening(kind: Opening["kind"], edge: number, edgeLen: number): Opening {
  const def = OPENING_DEFAULTS[kind];
  const width = Math.min(def.widthCm, Math.max(30, Math.floor(edgeLen)));
  return { id: newId("o"), kind, edge, offsetCm: Math.max(0, Math.round((edgeLen - width) / 2)), widthCm: width, heightCm: def.heightCm, sillCm: def.sillCm };
}

/**
 * Новый проём на свободном месте: сначала стороны без проёмов, затем свободные промежутки
 * на занятых сторонах. null — места нет нигде.
 */
export function placeOpening(space: Space, kind: Opening["kind"]): Opening | null {
  const def = OPENING_DEFAULTS[kind];
  const n = space.outline.length;
  const usable = Array.from({ length: n }, (_, i) => i).filter((i) => space.edges[i]?.type !== "open");
  const byLength = (a: number, b: number) => edgeLength(space, b) - edgeLength(space, a);
  const free = usable.filter((i) => !space.openings.some((o) => o.edge === i)).sort(byLength);
  const busy = usable.filter((i) => space.openings.some((o) => o.edge === i)).sort(byLength);
  const GAP = 30;
  for (const edge of [...free, ...busy]) {
    const L = Math.floor(edgeLength(space, edge));
    const width = def.widthCm;
    if (width + 2 * GAP > L) continue;
    const taken = space.openings
      .filter((o) => o.edge === edge)
      .map((o) => [o.offsetCm - GAP, o.offsetCm + o.widthCm + GAP] as const)
      .sort((a, b) => a[0] - b[0]);
    // Свободные промежутки вдоль стороны; проём ставится в середину самого длинного.
    const gaps: Array<[number, number]> = [];
    let cursor = GAP;
    for (const [s, e] of taken) {
      if (s - cursor >= width) gaps.push([cursor, s]);
      cursor = Math.max(cursor, e);
    }
    if (L - GAP - cursor >= width) gaps.push([cursor, L - GAP]);
    const best = gaps.sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
    if (!best) continue;
    const offset = Math.round(best[0] + (best[1] - best[0] - width) / 2);
    return { id: newId("o"), kind, edge, offsetCm: offset, widthCm: width, heightCm: def.heightCm, sillCm: def.sillCm };
  }
  return null;
}

export function newObstacle(kind: Obstacle["kind"], cx: number, cz: number): Obstacle {
  const def = OBSTACLE_DEFAULTS[kind];
  return { id: newId("b"), kind, shape: def.shape, xCm: Math.round(cx), zCm: Math.round(cz), widthCm: def.widthCm, depthCm: def.depthCm, heightCm: null, rotationDeg: 0 };
}

/** Обратное преобразование для изменения существующего проекта (5.7): контур — как «по точкам». */
export function draftFromSpace(space: Space, base: Draft = defaultDraft()): Draft {
  const xs = space.outline.map((p) => p[0]);
  const zs = space.outline.map((p) => p[1]);
  const w = Math.max(...xs);
  const dep = Math.max(...zs);
  const isRect =
    space.outline.length === 4 &&
    JSON.stringify(space.outline) ===
      JSON.stringify([
        [0, 0],
        [w, 0],
        [w, dep],
        [0, dep],
      ]);
  const outdoor = space.kind === "outdoor";
  const overrides: Record<number, EdgeType> = {};
  const boundary: EdgeType = outdoor ? (space.edges[0]?.type ?? "fence") : "wall";
  space.edges.forEach((e, i) => {
    if (e.type !== boundary) overrides[i] = e.type;
  });
  const wallMat = space.edges.find((e) => e.type === "wall")?.materialId ?? base.wallMaterial;
  return {
    ...base,
    step: 3,
    placeType: space.type,
    shape: isRect ? "rect" : "polygon",
    sizePreset: "custom",
    widthCm: w,
    depthCm: dep,
    heightCm: space.heightCm ?? base.heightCm,
    points: space.outline.map(([x, z]) => [x, z]),
    floorMaterial: space.floor.materialId,
    wallMaterial: wallMat,
    boundary,
    edgeOverrides: overrides,
    openings: space.openings,
    obstacles: space.obstacles,
    ...slopeFromTerrain(space.terrain),
  };
}

/** Направление и величина перепада по сетке, построенной buildTerrain. */
export function slopeFromTerrain(t: Terrain | null): { slopeDir: SlopeDir; slopeCm: number } {
  if (!t) return { slopeDir: "none", slopeCm: 0 };
  const rows = t.heights.length;
  const cols = t.heights[0]!.length;
  const at = (r: number, c: number) => t.heights[r]![c]!;
  const candidates: Array<[SlopeDir, number]> = [
    ["south", at(rows - 1, 0) - at(0, 0)],
    ["north", at(0, 0) - at(rows - 1, 0)],
    ["east", at(0, cols - 1) - at(0, 0)],
    ["west", at(0, 0) - at(0, cols - 1)],
  ];
  const [dir, cm] = candidates.reduce((a, b) => (b[1] > a[1] ? b : a));
  return cm > 0 ? { slopeDir: dir, slopeCm: cm } : { slopeDir: "none", slopeCm: 0 };
}
