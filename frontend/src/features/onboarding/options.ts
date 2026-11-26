/** Варианты ответов опроса (SPEC §5.1, §5.2). Пресеты — отправная точка, а не нормы. */
import type { EventType } from "../../api/projects";
import type { EdgeType, Obstacle, Opening, SceneDoc } from "../../editor/domain/scene";

export type SpaceType = SceneDoc["space"]["type"];
export type Seating = SceneDoc["event"]["seating"];

export interface PlaceOption {
  value: SpaceType;
  label: string;
  kind: "indoor" | "outdoor";
  presets: { s: [number, number]; m: [number, number]; l: [number, number] };
  heightCm: number | null;
  floor: string;
  boundary: EdgeType;
}

const room = { s: [300, 400], m: [400, 500], l: [500, 700] } as PlaceOption["presets"];
const banquet = { s: [1000, 1500], m: [1600, 2400], l: [2500, 4000] } as PlaceOption["presets"];
const restaurant = { s: [800, 1200], m: [1200, 1800], l: [1800, 2500] } as PlaceOption["presets"];
const conference = { s: [600, 900], m: [1000, 1500], l: [1500, 2500] } as PlaceOption["presets"];
const yard = { s: [600, 800], m: [1000, 1500], l: [1500, 2000] } as PlaceOption["presets"];
const terrace = { s: [300, 500], m: [600, 1000], l: [1000, 1500] } as PlaceOption["presets"];
const park = { s: [1000, 1500], m: [2000, 3000], l: [3000, 5000] } as PlaceOption["presets"];

export const PLACES: readonly PlaceOption[] = [
  { value: "room", label: "Комната", kind: "indoor", presets: room, heightCm: 270, floor: "laminate_light", boundary: "wall" },
  { value: "studio", label: "Квартира-студия", kind: "indoor", presets: room, heightCm: 270, floor: "laminate_light", boundary: "wall" },
  { value: "yard", label: "Двор", kind: "outdoor", presets: yard, heightCm: null, floor: "grass", boundary: "fence" },
  { value: "garden", label: "Сад", kind: "outdoor", presets: yard, heightCm: null, floor: "grass", boundary: "hedge" },
  { value: "terrace", label: "Терраса", kind: "outdoor", presets: terrace, heightCm: null, floor: "wood_deck", boundary: "fence" },
  { value: "roof", label: "Крыша", kind: "outdoor", presets: terrace, heightCm: null, floor: "wood_deck", boundary: "fence" },
  { value: "banquet_hall", label: "Банкетный зал", kind: "indoor", presets: banquet, heightCm: 450, floor: "parquet_oak", boundary: "wall" },
  { value: "restaurant", label: "Ресторан", kind: "indoor", presets: restaurant, heightCm: 350, floor: "parquet_oak", boundary: "wall" },
  { value: "hotel_lobby", label: "Гостиничный холл", kind: "indoor", presets: restaurant, heightCm: 450, floor: "marble_white", boundary: "wall" },
  { value: "conference_hall", label: "Конференц-зал", kind: "indoor", presets: conference, heightCm: 350, floor: "carpet_grey", boundary: "wall" },
  { value: "office", label: "Офис", kind: "indoor", presets: conference, heightCm: 300, floor: "carpet_grey", boundary: "wall" },
  { value: "beach", label: "Пляж", kind: "outdoor", presets: park, heightCm: null, floor: "sand", boundary: "open" },
  { value: "park", label: "Парк", kind: "outdoor", presets: park, heightCm: null, floor: "grass", boundary: "open" },
  { value: "pavilion", label: "Павильон", kind: "indoor", presets: banquet, heightCm: 600, floor: "tile_white", boundary: "wall" },
  { value: "custom", label: "Своё место", kind: "indoor", presets: room, heightCm: 300, floor: "laminate_light", boundary: "wall" },
];

export const placeOf = (t: SpaceType): PlaceOption => PLACES.find((p) => p.value === t) ?? PLACES[0]!;

export const EVENTS: ReadonlyArray<{ value: EventType; label: string; seating: Seating }> = [
  { value: "wedding", label: "Свадьба", seating: "banquet" },
  { value: "gender_party", label: "Гендер-пати", seating: "buffet" },
  { value: "birthday", label: "День рождения", seating: "banquet" },
  { value: "anniversary", label: "Юбилей", seating: "banquet" },
  { value: "corporate", label: "Корпоратив", seating: "banquet" },
  { value: "conference", label: "Конференция", seating: "conference" },
  { value: "exhibition", label: "Выставка", seating: "none" },
  { value: "concert", label: "Концерт", seating: "theater" },
  { value: "decor_only", label: "Просто оформление", seating: "none" },
  { value: "custom", label: "Другое событие", seating: "none" },
];

export const SEATINGS: ReadonlyArray<{ value: Seating; label: string }> = [
  { value: "banquet", label: "Банкет за столами" },
  { value: "buffet", label: "Фуршет" },
  { value: "theater", label: "Театр — ряды стульев" },
  { value: "conference", label: "Конференция за столами" },
  { value: "dance", label: "Танцпол" },
  { value: "none", label: "Без рассадки" },
];

export const SHAPES = [
  { value: "rect", label: "Прямоугольник" },
  { value: "l", label: "Г-образная" },
  { value: "circle", label: "Круг" },
  { value: "polygon", label: "По точкам" },
] as const;
export type ShapeKind = (typeof SHAPES)[number]["value"];

export const EDGE_TYPE_LABELS: Record<EdgeType, string> = { wall: "Стена", fence: "Забор", hedge: "Живая изгородь", open: "Открыто" };

export const OPENING_DEFAULTS: Record<Opening["kind"], { label: string; widthCm: number; heightCm: number; sillCm: number }> = {
  door: { label: "Дверь", widthCm: 90, heightCm: 210, sillCm: 0 },
  window: { label: "Окно", widthCm: 150, heightCm: 150, sillCm: 90 },
  arch: { label: "Арка / проход", widthCm: 200, heightCm: 240, sillCm: 0 },
};

export const OBSTACLE_DEFAULTS: Record<Obstacle["kind"], { label: string; shape: Obstacle["shape"]; widthCm: number; depthCm: number; outdoorOnly?: boolean }> = {
  column: { label: "Колонна", shape: "round", widthCm: 40, depthCm: 40 },
  pool: { label: "Бассейн", shape: "rect", widthCm: 400, depthCm: 300, outdoorOnly: true },
  tree: { label: "Дерево", shape: "round", widthCm: 150, depthCm: 150, outdoorOnly: true },
  flowerbed: { label: "Клумба", shape: "rect", widthCm: 200, depthCm: 100 },
  block: { label: "Препятствие", shape: "rect", widthCm: 100, depthCm: 100 },
};

export const SPACE_TYPE_LABEL = (t: SpaceType) => placeOf(t).label;
export const EVENT_LABEL = (t: EventType | null) => EVENTS.find((e) => e.value === t)?.label ?? null;
