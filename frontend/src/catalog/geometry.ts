/**
 * Каталог декора: геометрия для проверки размещения (SPEC §11.1) и простые параметрические
 * 3D-формы из примитивов. Все формы собственные — сторонние модели и лицензии не нужны.
 * Локальные оси: X вправо, Y вверх, Z вперёд (лицом в помещение); начало — центр основания.
 */
import { indexCatalog } from "../editor/domain/catalog";
import { MODEL_ITEMS } from "./modelItems";
import type { CatalogEntry, Part, Vec3 } from "./types";

export { CATEGORIES, type CatalogEntry, type Category, type Part, type Vec3 } from "./types";

const box = (w: number, h: number, d: number, at: Vec3, color: string, extra: Partial<Part> = {}): Part => ({ shape: "box", size: [w, h, d], at, color, ...extra });
const cyl = (r: number, h: number, at: Vec3, color: string, extra: Partial<Part> = {}, rTop = r): Part => ({ shape: "cyl", size: [r, h, rTop], at, color, ...extra });
const ball = (r: number, at: Vec3, color: string, extra: Partial<Part> = {}): Part => ({ shape: "sphere", size: [r, r, r], at, color, ...extra });
const legs = (x: number, z: number, h: number, color: string, r = 2.5): Part[] => [
  cyl(r, h, [-x, h / 2, -z], color),
  cyl(r, h, [x, h / 2, -z], color),
  cyl(r, h, [-x, h / 2, z], color),
  cyl(r, h, [x, h / 2, z], color),
];

const WOOD = "#8a6242";
const WHITE = "#f1ede6";
const GOLD = "#c9a24a";
const LEAF = "#4f7f45";

/** Круг цветов или шаров: n штук по радиусу r на высоте y. */
function ring(n: number, r: number, y: number, size: number, color: string, slot?: string): Part[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return ball(size, [Math.cos(a) * r, y + (i % 2) * size * 0.4, Math.sin(a) * r], color, { slot });
  });
}

/** Арка из шаров или цветов: полукруг шириной w и высотой h. */
function archParts(w: number, h: number, size: number, colors: string[], slot: string): Part[] {
  const r = w / 2 - size;
  const out: Part[] = [];
  const leg = h - r - size;
  for (let y = size; y < leg; y += size * 1.5) {
    out.push(ball(size, [-r, y, 0], colors[out.length % colors.length]!, { slot }));
    out.push(ball(size, [r, y, 0], colors[out.length % colors.length]!, { slot }));
  }
  for (let i = 0; i <= 14; i++) {
    const a = (Math.PI * i) / 14;
    out.push(ball(size, [Math.cos(a) * r, leg + Math.sin(a) * r, 0], colors[i % colors.length]!, { slot }));
  }
  return out;
}

const simple = (e: Omit<CatalogEntry, "scaleMin" | "scaleMax"> & Partial<Pick<CatalogEntry, "scaleMin" | "scaleMax">>): CatalogEntry => ({ scaleMin: 0.8, scaleMax: 1.2, ...e });

const PROCEDURAL: CatalogEntry[] = [
  // ---------------- Мебель
  simple({
    id: "table_round_8", nameRu: "Стол круглый на 8 персон", category: "Мебель", sizeCm: { w: 180, d: 180, h: 76 }, mount: "floor",
    colliders: [{ x: 0, z: 0, w: 180, d: 180, y0: 72, y1: 76 }, { x: 0, z: 0, w: 20, d: 20, y0: 0, y1: 72 }],
    supportSurfaces: [{ kind: "tabletop", x: 0, z: 0, w: 170, d: 170, y: 76 }],
    slots: { cloth: "Скатерть" },
    parts: [cyl(90, 4, [0, 74, 0], WHITE, { slot: "cloth" }), cyl(91, 24, [0, 62, 0], WHITE, { slot: "cloth" }), cyl(7, 72, [0, 36, 0], WOOD), cyl(35, 3, [0, 1.5, 0], WOOD)],
  }),
  simple({
    id: "table_rect_6", nameRu: "Стол прямоугольный на 6", category: "Мебель", sizeCm: { w: 180, d: 90, h: 76 }, mount: "floor", scaleMax: 1.5,
    colliders: [{ x: 0, z: 0, w: 180, d: 90, y0: 72, y1: 76 }, { x: -82, z: -37, w: 6, d: 6, y0: 0, y1: 72 }, { x: 82, z: -37, w: 6, d: 6, y0: 0, y1: 72 }, { x: -82, z: 37, w: 6, d: 6, y0: 0, y1: 72 }, { x: 82, z: 37, w: 6, d: 6, y0: 0, y1: 72 }],
    supportSurfaces: [{ kind: "tabletop", x: 0, z: 0, w: 176, d: 86, y: 76 }],
    slots: { top: "Столешница" },
    parts: [box(180, 4, 90, [0, 74, 0], WOOD, { slot: "top" }), ...legs(82, 37, 72, WOOD, 3)],
  }),
  simple({
    id: "table_cocktail", nameRu: "Стол коктейльный", category: "Мебель", sizeCm: { w: 70, d: 70, h: 110 }, mount: "floor",
    supportSurfaces: [{ kind: "tabletop", x: 0, z: 0, w: 66, d: 66, y: 110 }], slots: { cloth: "Скатерть" },
    parts: [cyl(35, 4, [0, 108, 0], WHITE, { slot: "cloth" }), cyl(4, 106, [0, 53, 0], "#777a80", { metal: true }), cyl(25, 3, [0, 1.5, 0], "#55585e", { metal: true })],
  }),
  simple({
    id: "chair_banquet", nameRu: "Стул банкетный", category: "Мебель", sizeCm: { w: 45, d: 50, h: 95 }, mount: "floor", scaleMin: 1, scaleMax: 1, seats: 1,
    colliders: [{ x: 0, z: 0, w: 45, d: 50, y0: 0, y1: 47 }, { x: 0, z: -22.5, w: 45, d: 5, y0: 47, y1: 95 }],
    slots: { seat: "Обивка" },
    parts: [box(45, 6, 50, [0, 44, 0], WHITE, { slot: "seat" }), box(45, 46, 5, [0, 72, -22.5], WHITE, { slot: "seat" }), ...legs(19, 21, 41, GOLD, 1.8)],
  }),
  // ---------------- Декорации
  simple({ id: "arch_balloon", nameRu: "Арка из шаров", category: "Декорации", sizeCm: { w: 240, d: 50, h: 240 }, mount: "floor", slots: { balls: "Шары" }, colliders: [{ x: -100, z: 0, w: 40, d: 50, y0: 0, y1: 240 }, { x: 100, z: 0, w: 40, d: 50, y0: 0, y1: 240 }, { x: 0, z: 0, w: 240, d: 50, y0: 200, y1: 240 }], parts: archParts(240, 240, 20, ["#f2a7c3", "#8ec9ef", "#ffffff"], "balls") }),
  simple({ id: "arch_flower", nameRu: "Арка цветочная", category: "Декорации", sizeCm: { w: 220, d: 40, h: 240 }, mount: "floor", slots: { flowers: "Цветы" }, colliders: [{ x: -95, z: 0, w: 30, d: 40, y0: 0, y1: 240 }, { x: 95, z: 0, w: 30, d: 40, y0: 0, y1: 240 }, { x: 0, z: 0, w: 220, d: 40, y0: 205, y1: 240 }], parts: archParts(220, 240, 15, ["#f4d0d8", "#ffffff", LEAF], "flowers") }),
  simple({ id: "balloons", nameRu: "Связка шаров", category: "Декорации", sizeCm: { w: 70, d: 70, h: 190 }, mount: "floor", slots: { balls: "Шары" }, parts: [cyl(12, 6, [0, 3, 0], GOLD, { metal: true }), cyl(0.6, 150, [0, 80, 0], "#bbbbbb"), ball(18, [-14, 150, 0], "#f2a7c3", { slot: "balls" }), ball(18, [14, 155, 8], "#8ec9ef", { slot: "balls" }), ball(18, [0, 170, -10], "#ffffff", { slot: "balls" })] }),
  simple({ id: "photozone", nameRu: "Фотозона", category: "Декорации", sizeCm: { w: 250, d: 40, h: 230 }, mount: "floor", slots: { panel: "Фон" }, parts: [box(240, 220, 8, [0, 118, -10], "#e8b9c6", { slot: "panel" }), box(250, 8, 40, [0, 4, 0], WOOD), ...ring(16, 45, 150, 9, "#ffffff")] }),
  simple({ id: "cake_stand", nameRu: "Подиум с тортом", category: "Декорации", sizeCm: { w: 60, d: 60, h: 120 }, mount: "floor", parts: [cyl(20, 70, [0, 35, 0], WHITE), cyl(30, 4, [0, 72, 0], GOLD, { metal: true }), cyl(24, 18, [0, 83, 0], "#fbf3ea"), cyl(17, 15, [0, 99, 0], "#f6c9d3"), cyl(10, 12, [0, 113, 0], "#fbf3ea")] }),
  // ---------------- Цветы
  simple({ id: "bouquet", nameRu: "Букет настольный", category: "Цветы", sizeCm: { w: 30, d: 30, h: 38 }, mount: "surface", slots: { flowers: "Цветы" }, parts: [cyl(6, 16, [0, 8, 0], "#dfe7ec", {}, 8), ...ring(6, 9, 24, 6, "#f29bb0", "flowers"), ball(7, [0, 30, 0], "#ffffff", { slot: "flowers" })] }),
  simple({ id: "vase_floor", nameRu: "Напольная ваза с цветами", category: "Цветы", sizeCm: { w: 60, d: 60, h: 150 }, mount: "floor", slots: { flowers: "Цветы" }, parts: [cyl(14, 70, [0, 35, 0], "#e9e4da", {}, 20), cyl(2, 45, [0, 90, 0], LEAF), ...ring(8, 20, 112, 10, "#ffffff", "flowers"), ball(14, [0, 132, 0], "#f2b6c6", { slot: "flowers" })] }),
  simple({ id: "flower_column", nameRu: "Цветочная колонна", category: "Цветы", sizeCm: { w: 56, d: 56, h: 175 }, mount: "floor", slots: { flowers: "Цветы" }, parts: [cyl(22, 8, [0, 4, 0], WHITE), cyl(9, 120, [0, 66, 0], WHITE), ...ring(8, 18, 135, 10, "#f29bb0", "flowers"), ...ring(5, 10, 152, 9, "#ffffff", "flowers"), ball(10, [0, 164, 0], "#f29bb0", { slot: "flowers" })] }),
  // ---------------- Освещение
  simple({ id: "chandelier_crystal", nameRu: "Люстра хрустальная", category: "Освещение", sizeCm: { w: 80, d: 80, h: 120 }, mount: "ceiling", scaleMax: 1.5, light: { y: 20, color: "#ffe2b0", intensity: 60, distance: 14 }, parts: [cyl(1.5, 70, [0, 85, 0], GOLD, { metal: true }), { shape: "torus", size: [36, 3, 0], at: [0, 40, 0], color: GOLD, metal: true }, ...ring(8, 36, 46, 5, "#fff4d6").map((p) => ({ ...p, glow: true })), cyl(2, 20, [0, 28, 0], GOLD, { metal: true }), ball(10, [0, 14, 0], "#fdf8ee", { glow: true })] }),
  simple({ id: "chandelier_modern", nameRu: "Люстра современная", category: "Освещение", sizeCm: { w: 70, d: 70, h: 80 }, mount: "ceiling", light: { y: 5, color: "#fff0d8", intensity: 45, distance: 12 }, parts: [cyl(1, 60, [0, 50, 0], "#222222"), cyl(35, 10, [0, 15, 0], "#2b2d33"), cyl(31, 3, [0, 9, 0], "#fff6e4", { glow: true })] }),
  simple({ id: "floor_lamp", nameRu: "Торшер", category: "Освещение", sizeCm: { w: 45, d: 45, h: 165 }, mount: "floor", light: { y: 150, color: "#ffd9a0", intensity: 18, distance: 7 }, slots: { shade: "Абажур" }, parts: [cyl(15, 4, [0, 2, 0], "#33363c", { metal: true }), cyl(1.5, 140, [0, 74, 0], "#33363c", { metal: true }), cyl(22, 28, [0, 150, 0], "#f6e3c0", { slot: "shade", glow: true }, 14)] }),
  simple({ id: "candles", nameRu: "Свечи", category: "Освещение", sizeCm: { w: 22, d: 22, h: 30 }, mount: "surface", light: { y: 32, color: "#ffb45e", intensity: 3, distance: 3 }, parts: [cyl(10, 2, [0, 1, 0], GOLD, { metal: true }), cyl(2.5, 22, [-5, 13, 0], "#fff8ea"), cyl(2.5, 16, [5, 10, 3], "#fff8ea"), ball(2, [-5, 27, 0], "#ffb040", { glow: true }), ball(2, [5, 21, 3], "#ffb040", { glow: true })] }),
  // ---------------- Текстиль (на стене)
  simple({ id: "curtain", nameRu: "Штора", category: "Текстиль", sizeCm: { w: 150, d: 16, h: 250 }, mount: "wall", allowOnWindow: true, slots: { fabric: "Ткань" }, parts: [box(158, 3, 3, [0, 248, 0], GOLD, { metal: true }), ...Array.from({ length: 9 }, (_, i) => cyl(9, 244, [-66 + i * 16.5, 124, 0], "#d9b8c4", { slot: "fabric" }, 7))] }),
  simple({ id: "wall_panel", nameRu: "Декоративная панель", category: "Декорации", sizeCm: { w: 120, d: 8, h: 160 }, mount: "wall", slots: { panel: "Панель" }, parts: [box(120, 160, 4, [0, 80, -2], "#b98a5a", { slot: "panel" }), ...Array.from({ length: 5 }, (_, i) => box(8, 150, 4, [-48 + i * 24, 80, 2], WOOD))] }),
  simple({ id: "picture", nameRu: "Картина", category: "Декорации", sizeCm: { w: 90, d: 5, h: 60 }, mount: "wall", slots: { art: "Полотно" }, parts: [box(90, 60, 3, [0, 30, -1], GOLD), box(80, 50, 2, [0, 30, 1.5], "#7fa8b8", { slot: "art" })] }),
  // ---------------- Покрытия
  simple({ id: "rug_round", nameRu: "Ковёр круглый", category: "Покрытия", sizeCm: { w: 300, d: 300, h: 1 }, mount: "covering", scaleMin: 0.5, scaleMax: 2, slots: { rug: "Ковёр" }, parts: [cyl(150, 1, [0, 0.5, 0], "#a9566a", { slot: "rug" }), cyl(120, 0.4, [0, 1.2, 0], "#e9d9c8")] }),
  simple({ id: "carpet_runner", nameRu: "Ковровая дорожка", category: "Покрытия", sizeCm: { w: 120, d: 500, h: 1 }, mount: "covering", scaleMin: 0.5, scaleMax: 2, slots: { rug: "Дорожка" }, parts: [box(120, 1, 500, [0, 0.5, 0], "#9c1f2e", { slot: "rug" }), box(8, 1.3, 500, [-52, 0.65, 0], GOLD), box(8, 1.3, 500, [52, 0.65, 0], GOLD)] }),
  simple({ id: "dance_floor", nameRu: "Танцпол", category: "Покрытия", sizeCm: { w: 400, d: 400, h: 2 }, mount: "covering", scaleMin: 0.5, scaleMax: 2, parts: Array.from({ length: 16 }, (_, i) => box(100, 2, 100, [-150 + (i % 4) * 100, 1, -150 + Math.floor(i / 4) * 100], (i + Math.floor(i / 4)) % 2 ? "#2e2f36" : "#e8e6e0")) }),
  // ---------------- Природа
  simple({ id: "tree_small", nameRu: "Деревце", category: "Природа", sizeCm: { w: 130, d: 130, h: 260 }, mount: "floor", colliders: [{ x: 0, z: 0, w: 40, d: 40, y0: 0, y1: 150 }, { x: 0, z: 0, w: 130, d: 130, y0: 150, y1: 260 }], parts: [cyl(9, 160, [0, 80, 0], WOOD, {}, 6), ball(65, [0, 195, 0], LEAF), ball(40, [20, 220, 15], "#5f9152")] }),
  simple({ id: "bush", nameRu: "Куст", category: "Природа", sizeCm: { w: 90, d: 90, h: 70 }, mount: "floor", parts: [ball(35, [0, 32, 0], LEAF), ball(24, [-20, 28, 10], "#5f9152"), ball(24, [20, 26, -8], "#436f3a")] }),
  // ---------------- Сцены
  simple({ id: "stage_modular", nameRu: "Сцена модульная", category: "Сцены", sizeCm: { w: 400, d: 300, h: 60 }, mount: "floor", scaleMin: 0.5, scaleMax: 2, supportSurfaces: [{ kind: "platform", x: 0, z: 0, w: 400, d: 300, y: 60 }], slots: { top: "Настил" }, parts: [box(400, 52, 300, [0, 26, 0], "#2b2d33"), box(400, 8, 300, [0, 56, 0], "#8a6242", { slot: "top" })] }),
  // ---------------- Аксессуары
  simple({ id: "plate_set", nameRu: "Тарелка с приборами", category: "Аксессуары", sizeCm: { w: 40, d: 30, h: 2 }, mount: "surface", parts: [cyl(13, 1.4, [0, 0.7, 0], "#ffffff"), cyl(8, 0.6, [0, 1.7, 0], "#eef0f2"), box(2, 1, 20, [-17, 0.5, 0], "#b9bcc2", { metal: true }), box(2, 1, 20, [17, 0.5, 0], "#b9bcc2", { metal: true })] }),
  simple({ id: "glass", nameRu: "Бокал", category: "Аксессуары", sizeCm: { w: 9, d: 9, h: 22 }, mount: "surface", parts: [cyl(4, 0.8, [0, 0.4, 0], "#dfeaf0"), cyl(0.7, 11, [0, 6, 0], "#dfeaf0"), cyl(2, 10, [0, 17, 0], "#e8f2f7", {}, 4.5)] }),
  simple({ id: "gift_box", nameRu: "Подарочная коробка", category: "Аксессуары", sizeCm: { w: 35, d: 35, h: 33 }, mount: "floor", slots: { paper: "Упаковка" }, parts: [box(34, 28, 34, [0, 14, 0], "#d46a80", { slot: "paper" }), box(35, 29, 6, [0, 14.5, 0], GOLD), box(6, 29, 35, [0, 14.5, 0], GOLD), ball(5, [0, 31, 0], GOLD)] }),
];

export const CATALOG: readonly CatalogEntry[] = [...MODEL_ITEMS, ...PROCEDURAL];

export const CATALOG_BY_ID = new Map(CATALOG.map((e) => [e.id, e]));
export const CATALOG_INDEX = indexCatalog(CATALOG);

/** Цвета, которые можно назначить слоту. Идентификатор материала в документе — "#rrggbb". */
export const COLOR_CHOICES = ["#ffffff", "#f1ede6", "#f2a7c3", "#d46a80", "#9c1f2e", "#e8a23c", "#c9a24a", "#4f7f45", "#8ec9ef", "#2f4f8f", "#7d5ba6", "#8a6242", "#7d8794", "#2b2d33"] as const;
