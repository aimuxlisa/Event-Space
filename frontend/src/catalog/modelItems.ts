/**
 * Реальные 3D-модели Poly Haven (CC0), реестр — DIPLOMA/ASSETS.md.
 * Габариты берутся из models.json (scripts/measure-models.mjs), чтобы масштаб был точным.
 */
import type { ColliderBox, SupportSurface } from "../editor/domain/catalog";
import type { Mount } from "../editor/domain/scene";
import type { Category, CatalogEntry } from "./types";
import sizes from "./models.json";

type Kind = "chair" | "table" | "round";
interface Def {
  file: keyof typeof sizes;
  nameRu: string;
  category: Category;
  mount?: Mount;
  kind?: Kind;
  seats?: number;
  /** at — высота источника как доля высоты модели. */
  light?: { at: number; color: string; intensity: number; distance: number };
}

const warm = "#ffdcaa";
const DEFS: Def[] = [
  { file: "dining_chair_02", nameRu: "Стул обеденный", category: "Мебель", kind: "chair", seats: 1 },
  { file: "painted_wooden_chair_01", nameRu: "Стул деревянный крашеный", category: "Мебель", kind: "chair", seats: 1 },
  { file: "plastic_monobloc_chair_01", nameRu: "Стул пластиковый", category: "Мебель", kind: "chair", seats: 1 },
  { file: "gallinera_chair", nameRu: "Стул с высокой спинкой", category: "Мебель", kind: "chair", seats: 1 },
  { file: "bar_chair_round_01", nameRu: "Барный стул", category: "Мебель", seats: 1 },
  { file: "chinese_stool", nameRu: "Табурет резной", category: "Мебель", seats: 1 },
  { file: "ArmChair_01", nameRu: "Кресло классическое", category: "Мебель", kind: "chair", seats: 1 },
  { file: "modern_arm_chair_01", nameRu: "Кресло современное", category: "Мебель", kind: "chair", seats: 1 },
  { file: "mid_century_lounge_chair", nameRu: "Кресло для отдыха", category: "Мебель", seats: 1 },
  { file: "Sofa_01", nameRu: "Диван двухместный", category: "Мебель", seats: 2 },
  { file: "sofa_02", nameRu: "Диван мягкий", category: "Мебель", seats: 3 },
  { file: "sofa_03", nameRu: "Диван большой", category: "Мебель", seats: 4 },
  { file: "painted_wooden_bench", nameRu: "Скамья деревянная", category: "Мебель", seats: 2 },
  { file: "round_wooden_table_01", nameRu: "Стол круглый деревянный", category: "Мебель", kind: "round" },
  { file: "round_wooden_table_02", nameRu: "Столик круглый", category: "Мебель", kind: "round" },
  { file: "dining_table", nameRu: "Стол обеденный большой", category: "Мебель", kind: "table" },
  { file: "painted_wooden_table", nameRu: "Стол длинный крашеный", category: "Мебель", kind: "table" },
  { file: "coffee_table_round_01", nameRu: "Журнальный стол круглый", category: "Мебель", kind: "round" },
  { file: "modern_coffee_table_01", nameRu: "Журнальный стол современный", category: "Мебель", kind: "table" },
  { file: "side_table_tall_01", nameRu: "Столик приставной высокий", category: "Мебель", kind: "round" },
  { file: "wooden_picnic_table", nameRu: "Стол для пикника", category: "Мебель", seats: 6 },
  { file: "ceramic_vase_01", nameRu: "Ваза керамическая", category: "Аксессуары", mount: "surface" },
  { file: "ceramic_vase_02", nameRu: "Ваза широкая", category: "Аксессуары", mount: "surface" },
  { file: "ceramic_vase_03", nameRu: "Ваза узкая", category: "Аксессуары", mount: "surface" },
  { file: "ceramic_vase_04", nameRu: "Ваза расписная", category: "Аксессуары", mount: "surface" },
  { file: "brass_vase_01", nameRu: "Ваза латунная", category: "Аксессуары", mount: "surface" },
  { file: "carrot_cake", nameRu: "Торт морковный", category: "Аксессуары", mount: "surface" },
  { file: "strawberry_chocolate_cake", nameRu: "Торт клубничный", category: "Аксессуары", mount: "surface" },
  { file: "potted_plant_04", nameRu: "Суккулент в горшке", category: "Природа", mount: "surface" },
  { file: "potted_plant_01", nameRu: "Растение напольное", category: "Природа" },
  { file: "planter_box_02", nameRu: "Ящик с растениями", category: "Природа" },
  { file: "Chandelier_01", nameRu: "Люстра классическая", category: "Освещение", mount: "ceiling", light: { at: 0.4, color: warm, intensity: 55, distance: 14 } },
  { file: "Chandelier_02", nameRu: "Люстра латунная", category: "Освещение", mount: "ceiling", light: { at: 0.4, color: warm, intensity: 50, distance: 13 } },
  { file: "lantern_chandelier_01", nameRu: "Люстра-фонарь", category: "Освещение", mount: "ceiling", light: { at: 0.35, color: warm, intensity: 40, distance: 11 } },
  { file: "modern_ceiling_lamp_01", nameRu: "Светильник подвесной", category: "Освещение", mount: "ceiling", light: { at: 0.1, color: "#fff0d8", intensity: 35, distance: 10 } },
  { file: "wooden_lantern_01", nameRu: "Фонарь деревянный", category: "Освещение", light: { at: 0.5, color: "#ffb45e", intensity: 6, distance: 5 } },
  { file: "vintage_oil_lamp", nameRu: "Лампа масляная", category: "Освещение", mount: "surface", light: { at: 0.6, color: "#ffb45e", intensity: 4, distance: 4 } },
  { file: "fancy_picture_frame_01", nameRu: "Картина в раме", category: "Декорации", mount: "wall" },
  { file: "ornate_mirror_01", nameRu: "Зеркало в резной раме", category: "Декорации", mount: "wall" },
  { file: "wall_clock", nameRu: "Часы настенные", category: "Декорации", mount: "wall" },
];

function colliders(kind: Kind | undefined, w: number, d: number, h: number): ColliderBox[] | undefined {
  if (kind === "chair") {
    const seat = Math.round(h * 0.48);
    return [
      { x: 0, z: 0, w, d, y0: 0, y1: seat },
      { x: 0, z: -d / 2 + 6, w, d: 12, y0: seat, y1: h },
    ];
  }
  if (kind === "round") {
    return [
      { x: 0, z: 0, w, d, y0: h - 5, y1: h },
      { x: 0, z: 0, w: w * 0.2, d: d * 0.2, y0: 0, y1: h - 5 },
    ];
  }
  if (kind === "table") {
    const legs: ColliderBox[] = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ x: sx * (w / 2 - 6), z: sz * (d / 2 - 6), w: 8, d: 8, y0: 0, y1: h - 5 })));
    return [{ x: 0, z: 0, w, d, y0: h - 5, y1: h }, ...legs];
  }
  return undefined;
}

export const MODEL_ITEMS: CatalogEntry[] = DEFS.map((def) => {
  const { min, max } = sizes[def.file] as { min: number[]; max: number[] };
  const [w, h, d] = [0, 1, 2].map((i) => Math.max(1, Math.round(max[i]! - min[i]!))) as [number, number, number];
  const tabletop: SupportSurface[] | undefined =
    def.kind === "table" || def.kind === "round" ? [{ kind: "tabletop", x: 0, z: 0, w: Math.max(10, w * 0.92), d: Math.max(10, d * 0.92), y: h }] : undefined;
  return {
    id: `ph_${def.file.toLowerCase()}`,
    nameRu: def.nameRu,
    category: def.category,
    sizeCm: { w, d, h },
    mount: def.mount ?? "floor",
    colliders: colliders(def.kind, w, d, h),
    supportSurfaces: tabletop,
    seats: def.seats,
    scaleMin: 0.8,
    scaleMax: 1.25,
    parts: [],
    model: {
      url: `/models/${def.file}.glb`,
      preview: `/previews/${def.file}.png`,
      /** Смещение, чтобы начало координат было в центре основания, см. */
      offset: [-(min[0]! + max[0]!) / 2, -min[1]!, -(min[2]! + max[2]!) / 2],
    },
    light: def.light ? { y: Math.round(h * def.light.at), color: def.light.color, intensity: def.light.intensity, distance: def.light.distance } : undefined,
  };
});
