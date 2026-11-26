import { describe, expect, it } from "vitest";
import { assetUnitToScene, cm2ToM2, cmToScene, formatAreaM2, formatLengthM, metersInputToCm, normalizeDeg, sceneToCm } from "../../../src/editor/domain/units";
import { area, circlePolygon, convexInsidePolygon, convexOverlap, obbCorners, perimeter, pointInPolygon, selfIntersections, type Vec } from "../../../src/editor/geometry/polygon";
import { groundHeightAt, maxSlopeDeg, validateSpace } from "../../../src/editor/geometry/space";
import type { Space } from "../../../src/editor/domain/scene";
import { HALL, L_ROOM, YARD } from "./fixtures";

const codes = (s: Space) => validateSpace(s).map((i) => i.code);
const with_ = (s: Space, patch: Partial<Space>): Space => ({ ...s, ...patch });

describe("единицы (AC-05)", () => {
  it("объект шириной 100 см — ровно 1 единица сцены", () => {
    expect(cmToScene(100)).toBe(1);
    expect(sceneToCm(cmToScene(100))).toBe(100);
  });

  it("модель в м, см и мм приводится к сцене один раз", () => {
    // Модель шириной 1 м, записанная в разных единицах файла, даёт одну и ту же ширину в сцене.
    expect(1 * assetUnitToScene("m")).toBeCloseTo(1);
    expect(100 * assetUnitToScene("cm")).toBeCloseTo(1);
    expect(1000 * assetUnitToScene("mm")).toBeCloseTo(1);
  });

  it("ввод в метрах → целые сантиметры", () => {
    expect(metersInputToCm("15")).toBe(1500);
    expect(metersInputToCm("12,5")).toBe(1250);
    expect(metersInputToCm("2.35")).toBe(235);
    expect(metersInputToCm("2,357")).toBe(236);
    expect(metersInputToCm("пять")).toBeNull();
  });

  it("подписи по-русски", () => {
    expect(formatLengthM(1250)).toBe("12,5 м");
    expect(formatAreaM2(1500 * 1000)).toBe("150 м²");
    expect(cm2ToM2(240_000)).toBe(24);
  });

  it("угол приводится к [0, 360)", () => {
    expect(normalizeDeg(-15)).toBe(345);
    expect(normalizeDeg(375)).toBe(15);
    expect(normalizeDeg(360)).toBe(0);
  });
});

describe("многоугольники", () => {
  const sq: Vec[] = [
    [0, 0],
    [100, 0],
    [100, 100],
    [0, 100],
  ];

  it("площадь и периметр Г-образной комнаты", () => {
    const l = L_ROOM.outline as Vec[];
    expect(area(l)).toBe(600 * 300 + 300 * 200);
    expect(perimeter(l)).toBe(600 + 300 + 300 + 200 + 300 + 500);
  });

  it("круг из 32 вершин близок к настоящему", () => {
    const c = circlePolygon(0, 0, 100);
    expect(c).toHaveLength(32);
    expect(area(c) / (Math.PI * 100 * 100)).toBeGreaterThan(0.99);
  });

  it("точка на границе считается внутри, снаружи — нет", () => {
    expect(pointInPolygon([100, 50], sq)).toBe(true);
    expect(pointInPolygon([100.05, 50], sq)).toBe(true);
    expect(pointInPolygon([100.5, 50], sq)).toBe(false);
  });

  it("самопересечение «бабочкой» найдено, обычный контур чист", () => {
    expect(selfIntersections(sq)).toEqual([]);
    expect(
      selfIntersections([
        [0, 0],
        [100, 100],
        [100, 0],
        [0, 100],
      ]),
    ).not.toEqual([]);
  });

  it("касание прямоугольников — не пересечение, проникновение больше 0,1 см — пересечение", () => {
    const a = obbCorners({ cx: 50, cz: 50, hw: 50, hd: 50, angleDeg: 0 });
    expect(convexOverlap(a, obbCorners({ cx: 150, cz: 50, hw: 50, hd: 50, angleDeg: 0 }))).toBe(false);
    expect(convexOverlap(a, obbCorners({ cx: 149.95, cz: 50, hw: 50, hd: 50, angleDeg: 0 }))).toBe(false);
    expect(convexOverlap(a, obbCorners({ cx: 149.8, cz: 50, hw: 50, hd: 50, angleDeg: 0 }))).toBe(true);
  });

  it("повёрнутый на 45° квадрат: SAT отличает от ограничивающих рамок", () => {
    const diamond = obbCorners({ cx: 0, cz: 0, hw: 50, hd: 50, angleDeg: 45 });
    // Рамки пересекаются, сами фигуры — нет.
    const corner = obbCorners({ cx: 60, cz: 60, hw: 10, hd: 10, angleDeg: 0 });
    expect(convexOverlap(diamond, corner)).toBe(false);
  });

  it("предмет над вырезом Г-образной комнаты — снаружи, хотя все углы рядом", () => {
    const l = L_ROOM.outline as Vec[];
    // Центр в вырезе: углы частично внутри, частично снаружи.
    expect(convexInsidePolygon(obbCorners({ cx: 320, cz: 320, hw: 40, hd: 40, angleDeg: 0 }), l)).toBe(false);
    // Углы все внутри, но внутрь предмета торчит угол выреза.
    expect(convexInsidePolygon(obbCorners({ cx: 300, cz: 300, hw: 30, hd: 30, angleDeg: 45 }), l)).toBe(false);
    expect(convexInsidePolygon(obbCorners({ cx: 150, cz: 400, hw: 50, hd: 50, angleDeg: 0 }), l)).toBe(true);
  });
});

describe("проверка пространства (4.3)", () => {
  it("правильные пространства без замечаний", () => {
    expect(validateSpace(HALL)).toEqual([]);
    expect(validateSpace(L_ROOM)).toEqual([]);
    expect(validateSpace(YARD)).toEqual([]);
  });

  it("контур", () => {
    expect(codes(with_(L_ROOM, { outline: [[0, 0], [90, 0], [90, 90], [0, 90]] }))).toContain("OUTLINE_TOO_SMALL");
    expect(codes(with_(HALL, { outline: [[0, 0], [10000, 0], [10000, 10001], [0, 10001]] }))).toContain("OUTLINE_TOO_LARGE");
    expect(codes(with_(HALL, { outline: [[0, 0], [400, 400], [400, 0], [0, 400]] }))).toContain("OUTLINE_SELF_INTERSECTS");
    expect(codes(with_(HALL, { outline: [[0, 0], [400, 0], [400, 0], [0, 400]] }))).toContain("EDGE_DEGENERATE");
  });

  it("проёмы", () => {
    const door = HALL.openings[0]!;
    expect(codes(with_(HALL, { openings: [{ ...door, offsetCm: 2300 }] }))).toContain("OPENING_OUTSIDE_EDGE");
    expect(codes(with_(HALL, { openings: [{ ...door, offsetCm: 2220 }] }))).toEqual([]); // ровно до конца стены
    expect(codes(with_(HALL, { openings: [door, { ...door, id: "d2", offsetCm: 400 }] }))).toContain("OPENINGS_OVERLAP");
    expect(codes(with_(HALL, { openings: [door, { ...door, id: "d2", offsetCm: 480 }] }))).toEqual([]); // касаются
    expect(codes(with_(HALL, { openings: [{ ...door, widthCm: 50 }] }))).toContain("OPENING_SIZE");
    expect(codes(with_(HALL, { openings: [{ ...door, sillCm: 10 }] }))).toContain("OPENING_SIZE");
    expect(codes(with_(HALL, { heightCm: 240 }))).toContain("OPENING_ABOVE_CEILING");
    expect(codes(with_(YARD, { openings: [{ ...YARD.openings[0]!, edge: 2 }] }))).toContain("OPENING_ON_OPEN_EDGE");
    expect(codes(with_(YARD, { openings: [{ id: "w", kind: "window", edge: 0, offsetCm: 0, widthCm: 100, heightCm: 100, sillCm: 50 }] }))).toContain("WINDOW_OUTDOOR");
  });

  it("препятствия", () => {
    const col = HALL.obstacles[0]!;
    expect(codes(with_(HALL, { obstacles: [{ ...col, xCm: 10 }] }))).toContain("OBSTACLE_OUTSIDE");
    expect(codes(with_(HALL, { obstacles: [col, { ...col, id: "c2", xCm: 620 }] }))).toContain("OBSTACLES_OVERLAP");
    expect(codes(with_(HALL, { obstacles: [{ ...col, widthCm: 400, depthCm: 400 }] }))).toContain("OBSTACLE_SIZE");
    expect(codes(with_(HALL, { obstacles: [{ ...YARD.obstacles[0]! }] }))).toContain("POOL_INDOOR");
  });

  it("сетка рельефа должна покрывать участок", () => {
    expect(codes(with_(YARD, { terrain: { stepCm: 100, heights: [[0, 0], [0, 0]] } }))).toContain("TERRAIN_TOO_SMALL");
  });
});

describe("рельеф (4.7)", () => {
  it("высота интерполируется между узлами", () => {
    expect(groundHeightAt(YARD, 100, 100)).toBe(0);
    expect(groundHeightAt(YARD, 1200, 500)).toBe(60);
    expect(groundHeightAt(YARD, 1150, 500)).toBeCloseTo(30);
    expect(groundHeightAt(HALL, 500, 500)).toBe(0);
  });

  it("уклон: ровно — 0°, склон 60 см на 100 см — около 31°", () => {
    const flat = obbCorners({ cx: 300, cz: 300, hw: 50, hd: 50, angleDeg: 0 });
    const steep = obbCorners({ cx: 1300, cz: 300, hw: 50, hd: 50, angleDeg: 0 });
    expect(maxSlopeDeg(YARD, flat)).toBe(0);
    expect(maxSlopeDeg(YARD, steep)).toBeCloseTo((Math.atan(0.6) * 180) / Math.PI, 0);
  });
});
