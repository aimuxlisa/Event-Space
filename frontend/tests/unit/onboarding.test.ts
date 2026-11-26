/** Сборка пространства из ответов опроса (TASKS 5.2–5.6, 5.8; AC-03, AC-04). */
import { describe, expect, it } from "vitest";
import {
  applyEvent,
  applyPlace,
  applyPreset,
  buildOutline,
  buildScene,
  buildSpace,
  buildTerrain,
  checkStep,
  defaultDraft,
  defaultProjectName,
  draftFromSpace,
  finalCheck,
  newObstacle,
  newOpening,
  placeOpening,
  slopeFromTerrain,
  type Draft,
} from "../../src/features/onboarding/draft";
import { parseScene } from "../../src/editor/domain/scene";
import { area, signedArea, type Vec } from "../../src/editor/geometry/polygon";
import { groundHeightAt, validateSpace } from "../../src/editor/geometry/space";

const yard = (patch: Partial<Draft> = {}): Draft => ({ ...applyPlace(defaultDraft(), "yard"), ...patch });
const hall = (patch: Partial<Draft> = {}): Draft => ({ ...applyPlace(defaultDraft(), "banquet_hall"), ...patch });

describe("ответы → пространство", () => {
  it("двор 10 × 15 м даёт 150 м² без потолка (AC-03)", () => {
    const d = yard({ sizePreset: "custom", widthCm: 1000, depthCm: 1500 });
    const s = buildSpace(d);
    expect(s.kind).toBe("outdoor");
    expect(s.heightCm).toBeNull();
    expect(area(s.outline as Vec[]) / 10_000).toBe(150);
    expect(s.edges.every((e) => e.type === "fence")).toBe(true);
    expect(s.floor.materialId).toBe("grass");
    expect(validateSpace(s)).toEqual([]);
  });

  it("выбор места подставляет пресет, высоту и пол", () => {
    const d = hall();
    expect([d.widthCm, d.depthCm, d.heightCm, d.floorMaterial]).toEqual([1600, 2400, 450, "parquet_oak"]);
    expect(applyPreset(d, "l")).toMatchObject({ widthCm: 2500, depthCm: 4000, sizePreset: "l" });
    expect(applyPreset(d, "custom")).toMatchObject({ widthCm: 1600, sizePreset: "custom" });
  });

  it("событие подставляет формат рассадки", () => {
    expect(applyEvent(hall(), "wedding").seating).toBe("banquet");
    expect(applyEvent(yard(), "gender_party").seating).toBe("buffet");
  });

  it("Г-образная форма: 6 вершин, вырез в правом нижнем углу", () => {
    const d = hall({ shape: "l", widthCm: 1000, depthCm: 800, cutWidthCm: 400, cutDepthCm: 300 });
    const o = buildOutline(d);
    expect(o).toHaveLength(6);
    expect(area(o as Vec[])).toBe(1000 * 800 - 400 * 300);
    expect(validateSpace(buildSpace(d))).toEqual([]);
  });

  it("круг: 32 вершины, начало координат в углу рамки", () => {
    const o = buildOutline(hall({ shape: "circle", diameterCm: 1200 }));
    expect(o).toHaveLength(32);
    expect(Math.min(...o.map((p) => p[0]))).toBe(0);
    expect(Math.min(...o.map((p) => p[1]))).toBe(0);
    expect(area(o as Vec[]) / (Math.PI * 600 * 600)).toBeGreaterThan(0.99);
  });

  it("многоугольник по точкам сдвигается к началу и выравнивает обход", () => {
    const pts: Array<[number, number]> = [
      [100, 100],
      [100, 700],
      [900, 700],
      [900, 100],
    ]; // обход в обратную сторону
    const o = buildOutline(hall({ shape: "polygon", points: pts }));
    expect(signedArea(o as Vec[])).toBeGreaterThan(0);
    expect(o).toContainEqual([0, 0]);
  });

  it("самопересекающийся многоугольник не пропускает шаг размеров (5.5)", () => {
    const d = hall({
      shape: "polygon",
      points: [
        [0, 0],
        [800, 800],
        [800, 0],
        [0, 800],
      ],
    });
    const c = checkStep(d, 4);
    expect(c.ok).toBe(false);
    expect(c.message).toBe("Стороны контура пересекаются");
  });

  it("обязательны только место (шаг 1) и размеры (шаг 4)", () => {
    expect(checkStep(defaultDraft(), 1).ok).toBe(false);
    expect(checkStep(hall(), 1).ok).toBe(true);
    expect(checkStep(hall({ widthCm: 50 }), 4).ok).toBe(false);
    expect(checkStep(hall({ shape: "l", cutWidthCm: 1600 }), 4).ok).toBe(false);
    expect(checkStep(hall({ name: "" }), 8).ok).toBe(false);
    expect(checkStep(hall({ name: "Свадьба" }), 8).ok).toBe(true);
  });

  it("границы участка: общий тип и отдельная сторона", () => {
    const s = buildSpace(yard({ boundary: "hedge", edgeOverrides: { 2: "open" } }));
    expect(s.edges.map((e) => e.type)).toEqual(["hedge", "hedge", "open", "hedge"]);
    expect(buildSpace(hall({ wallMaterial: "brick_red" })).edges[0]).toEqual({ type: "wall", materialId: "brick_red" });
  });
});

describe("проёмы и препятствия (5.6, AC-04)", () => {
  it("дверь по центру стороны, окно, колонна — без ошибок", () => {
    const base = hall({ widthCm: 1600, depthCm: 2400 });
    const d: Draft = {
      ...base,
      openings: [newOpening("door", 0, 1600), newOpening("window", 1, 2400)],
      obstacles: [newObstacle("column", 800, 1200)],
    };
    const s = buildSpace(d);
    expect(s.openings[0]).toMatchObject({ kind: "door", edge: 0, offsetCm: 755, widthCm: 90 });
    expect(validateSpace(s)).toEqual([]);
  });

  it("проём за пределами стороны и колонна за стеной — ошибки шага 7", () => {
    const base = hall({ widthCm: 1000, depthCm: 1000 });
    const d: Draft = { ...base, openings: [{ ...newOpening("door", 0, 1000), offsetCm: 950 }], obstacles: [newObstacle("column", 5, 500)] };
    const c = checkStep(d, 7);
    expect(c.ok).toBe(false);
    expect(c.issues!.map((i) => i.code).sort()).toEqual(["OBSTACLE_OUTSIDE", "OPENING_OUTSIDE_EDGE"]);
  });

  it("при смене места на помещение бассейн и деревья убираются, на улицу — окна", () => {
    const d = { ...yard(), obstacles: [newObstacle("pool", 500, 500), newObstacle("column", 200, 200)] };
    expect(applyPlace(d, "room").obstacles.map((o) => o.kind)).toEqual(["column"]);
    const inside = { ...hall(), openings: [newOpening("window", 0, 1600), newOpening("door", 0, 1600)] };
    expect(applyPlace(inside, "yard").openings.map((o) => o.kind)).toEqual(["door"]);
  });
});

describe("место для нового проёма", () => {
  it("каждый новый проём — на свободном месте, без пересечений", () => {
    let space = buildSpace(hall({ widthCm: 1600, depthCm: 2400 }));
    for (const kind of ["door", "window", "window", "window", "window", "arch"] as const) {
      const o = placeOpening(space, kind);
      expect(o).not.toBeNull();
      space = { ...space, openings: [...space.openings, o!] };
    }
    expect(validateSpace(space)).toEqual([]);
    // Первые проёмы занимают разные стороны, начиная с самых длинных.
    expect(space.openings.slice(0, 4).map((o) => o.edge).sort()).toEqual([0, 1, 2, 3]);
  });

  it("открытые стороны пропускаются; если места нет — null", () => {
    const s = buildSpace(yard({ widthCm: 300, depthCm: 300, boundary: "open", edgeOverrides: { 0: "fence" } }));
    const gate = placeOpening(s, "arch");
    expect(gate?.edge).toBe(0);
    expect(placeOpening({ ...s, openings: [gate!] }, "arch")).toBeNull();
  });
});

describe("рельеф (5.8)", () => {
  it("земля поднимается к выбранной стороне на заданную величину", () => {
    const s = buildSpace(yard({ widthCm: 1000, depthCm: 1500, slopeDir: "south", slopeCm: 60 }));
    expect(s.terrain).not.toBeNull();
    expect(groundHeightAt(s, 500, 0)).toBe(0);
    expect(groundHeightAt(s, 500, 1500)).toBe(60);
    expect(groundHeightAt(s, 500, 750)).toBeCloseTo(30);
    expect(validateSpace(s)).toEqual([]);
  });

  it("ровный участок — без сетки; в помещении рельефа нет", () => {
    expect(buildSpace(yard({ slopeDir: "none", slopeCm: 50 })).terrain).toBeNull();
    expect(buildSpace(hall({ slopeDir: "east", slopeCm: 50 })).terrain).toBeNull();
  });

  it("направление и величина восстанавливаются из сетки", () => {
    for (const dir of ["north", "south", "west", "east"] as const) {
      const t = buildTerrain(buildOutline(yard()), dir, 80);
      expect(slopeFromTerrain(t)).toEqual({ slopeDir: dir, slopeCm: 80 });
    }
  });
});

describe("готовый документ", () => {
  it("сцена из опроса проходит схему и содержит гостей и формат", () => {
    const d = applyEvent(hall({ guests: 150, name: "Свадьба" }), "wedding");
    const r = finalCheck(d);
    expect(r.ok).toBe(true);
    const scene = buildScene(d);
    expect(parseScene(scene).ok).toBe(true);
    expect(scene.event).toEqual({ guests: 150, seating: "banquet" });
    expect(scene.items).toEqual([]);
  });

  it("название по умолчанию", () => {
    expect(defaultProjectName(applyEvent(yard(), "gender_party"))).toBe("Гендер-пати — двор");
    expect(defaultProjectName(applyEvent(hall(), "decor_only"))).toBe("Банкетный зал");
  });

  it("обратное преобразование: пространство → черновик → то же пространство (5.7)", () => {
    for (const d of [
      hall({ openings: [newOpening("door", 0, 1600)], obstacles: [newObstacle("column", 400, 400)] }),
      hall({ shape: "l", widthCm: 1000, depthCm: 800, cutWidthCm: 400, cutDepthCm: 300 }),
      yard({ boundary: "hedge", edgeOverrides: { 1: "open" }, slopeDir: "east", slopeCm: 40 }),
    ]) {
      const s = buildSpace(d);
      expect(buildSpace(draftFromSpace(s))).toEqual(s);
    }
  });
});
