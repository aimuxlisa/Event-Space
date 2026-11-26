/** Проверка размещения: тест на каждый код SPEC §8.3 и каждое разрешённое исключение §8.2 (TASKS 4.4). */
import { describe, expect, it } from "vitest";
import type { Item, SceneDoc } from "../../../src/editor/domain/scene";
import { validateAllItems, validatePlacement, type PlacementCode } from "../../../src/editor/geometry/placement";
import { groundHeightAt } from "../../../src/editor/geometry/space";
import { CAT, HALL, item, L_ROOM, scene, YARD } from "./fixtures";

function check(doc: SceneDoc, candidate: Item) {
  return validatePlacement({ doc, catalog: CAT }, candidate);
}
function expectCode(doc: SceneDoc, candidate: Item, code: PlacementCode | null) {
  const r = check(doc, candidate);
  expect({ code: r.code, msg: r.messageRu }).toMatchObject({ code });
  expect(r.valid).toBe(code === null);
  if (code !== null) expect(r.messageRu.length).toBeGreaterThan(5);
  return r;
}

const hall = (items: Item[] = []) => scene(HALL, items);
const table = (x = 1200, z = 800, extra: Partial<Item> = {}) => item("t1", "table_round_8", x, z, extra);

describe("OUT_OF_SPACE", () => {
  it("стол целиком внутри и касаясь стены — можно", () => {
    expectCode(hall(), table(), null);
    expectCode(hall(), table(90, 800), null);
  });
  it("стол выходит за стену", () => {
    expectCode(hall(), table(80, 800), "OUT_OF_SPACE");
  });
  it("диван у стены: после поворота на 45° угол выходит наружу", () => {
    const sofa = item("s", "sofa", 1200, 46);
    expectCode(hall(), sofa, null);
    expectCode(hall(), { ...sofa, rotationDeg: 45 }, "OUT_OF_SPACE");
  });
  it("Г-образная комната: диван над вырезом — снаружи", () => {
    expectCode(scene(L_ROOM), item("s", "sofa", 400, 330), "OUT_OF_SPACE");
    expectCode(scene(L_ROOM), item("s", "sofa", 400, 200), null);
  });
  it("масштаб увеличивает контур", () => {
    expectCode(hall(), table(100, 800, { scale: 1 }), null);
    expectCode(hall(), table(100, 800, { scale: 1.2 }), "OUT_OF_SPACE");
  });
});

describe("ABOVE_CEILING", () => {
  it("арка 240 см в комнате высотой 220 см", () => {
    const low = scene({ ...L_ROOM, heightCm: 220 });
    expectCode(low, item("a", "arch_flower", 150, 250), "ABOVE_CEILING");
    expectCode(scene(L_ROOM), item("a", "arch_flower", 150, 250), null);
  });
});

describe("NO_SUPPORT", () => {
  it("предмет на полу не висит в воздухе и не уходит под пол", () => {
    expectCode(hall(), table(1200, 800, { yCm: 10 }), "NO_SUPPORT");
    expectCode(hall(), table(1200, 800, { yCm: -5 }), "NO_SUPPORT");
    expectCode(hall(), table(1200, 800, { yCm: 0.3 }), null);
  });
  it("ваза на столе: на поверхности — можно, выше или за краем — нет", () => {
    const doc = hall([table()]);
    const vase = item("v", "vase_small", 1200, 800, { yCm: 76, supportId: "t1" });
    expectCode(doc, vase, null);
    expectCode(doc, { ...vase, yCm: 90 }, "NO_SUPPORT");
    expectCode(doc, { ...vase, xCm: 1290 }, "NO_SUPPORT");
  });
  it("ваза на стуле — у стула нет поверхности", () => {
    const doc = hall([item("c", "chair_banquet", 1200, 800)]);
    expectCode(doc, item("v", "vase_small", 1200, 800, { yCm: 47, supportId: "c" }), "NO_SUPPORT");
  });
  it("люстра крепится к потолку; на открытой площадке потолка нет", () => {
    const ch = item("l", "chandelier", 1200, 800, { yCm: 330 });
    expectCode(hall(), ch, null);
    expectCode(hall(), { ...ch, yCm: 300 }, "NO_SUPPORT");
    expectCode(scene(YARD), { ...ch, xCm: 300, zCm: 300 }, "NO_SUPPORT");
  });
  it("зеркало прилегает к стене; на открытой стороне участка стены нет", () => {
    // Восточная стена (ребро 1), лицом на запад: поворот 90°.
    const mirror = item("m", "mirror_wall", 2398, 1200, { wallEdge: 1, rotationDeg: 90, yCm: 120 });
    expectCode(hall(), mirror, null);
    expectCode(hall(), { ...mirror, xCm: 2300 }, "NO_SUPPORT");
    const yardMirror = item("m", "mirror_wall", 700, 998, { wallEdge: 2, rotationDeg: 180, yCm: 100 });
    expectCode(scene(YARD), yardMirror, "NO_SUPPORT");
  });
});

describe("IN_WATER и TOO_STEEP (открытая площадка)", () => {
  it("арка в бассейне", () => {
    expectCode(scene(YARD), item("a", "arch_flower", 700, 700), "IN_WATER");
  });
  it("арка на ровной земле — можно, на склоне круче 15° — нет", () => {
    expectCode(scene(YARD), item("a", "arch_flower", 500, 500), null);
    expectCode(scene(YARD), item("a", "arch_flower", 1350, 300, { yCm: groundHeightAt(YARD, 1350, 300) }), "TOO_STEEP");
  });
  it("на склоне предмет стоит на высоте земли в точке привязки", () => {
    expectCode(scene(YARD), item("a", "arch_flower", 1150, 200, { yCm: 0 }), "NO_SUPPORT");
  });
});

describe("ON_OPENING", () => {
  // Окно на восточной стене: отступ 400–600 см, высота 90–270 см.
  const mirror = item("m", "mirror_wall", 2398, 500, { wallEdge: 1, rotationDeg: 90, yCm: 120 });
  it("зеркало на окне — нельзя, рядом с окном — можно", () => {
    expectCode(hall(), mirror, "ON_OPENING");
    expectCode(hall(), { ...mirror, zCm: 1000 }, null);
  });
  it("штора на окне — можно (исключение)", () => {
    expectCode(hall(), item("c", "curtain", 2395, 500, { wallEdge: 1, rotationDeg: 90, yCm: 20 }), null);
  });
  it("зеркало на двери — нельзя", () => {
    expectCode(hall(), item("m", "mirror_wall", 390, 2, { wallEdge: 0, rotationDeg: 0, yCm: 100 }), "ON_OPENING");
  });
  it("зеркало, повёрнутое не лицом в зал — ошибка данных", () => {
    expectCode(hall(), { ...mirror, zCm: 1000, rotationDeg: 270 }, "BAD_DATA");
  });
});

describe("BLOCKS_DOOR", () => {
  // Дверь: северная стена, 300–480 см; зона — 100 см в зал.
  it("стол в зоне перед дверью — нельзя, сразу за зоной — можно", () => {
    expectCode(hall(), table(390, 150), "BLOCKS_DOOR");
    expectCode(hall(), table(390, 190), null);
  });
  it("ковёр у двери — можно", () => {
    expectCode(hall(), item("r", "rug_round", 390, 150), null);
  });
  it("проход в ограде на участке тоже нельзя загораживать", () => {
    expectCode(scene(YARD), item("a", "arch_flower", 700, 60), "BLOCKS_DOOR");
  });
});

describe("OVERLAP и разрешённые пары", () => {
  it("два стола пересекаются; касаются — можно", () => {
    const doc = hall([table()]);
    expectCode(doc, item("t2", "table_round_8", 1300, 800), "OVERLAP");
    expectCode(doc, item("t2", "table_round_8", 1380, 800), null);
  });
  it("стул задвинут под стол, не задевая ножку — можно", () => {
    const doc = hall([table()]);
    // Стул смотрит на стол (лицом к +Z, спинка сзади): край столешницы z = 710,
    // спинка (z − 25…z − 20) остаётся снаружи, сиденье заходит под столешницу.
    expectCode(doc, item("c", "chair_banquet", 1200, 725), null);
    // Задвинут глубже — спинка упирается в столешницу.
    expectCode(doc, item("c", "chair_banquet", 1200, 740), "OVERLAP");
  });
  it("стул задевает ножку стола", () => {
    expectCode(hall([table()]), item("c", "chair_banquet", 1200, 790), "OVERLAP");
  });
  it("спинка стула упирается в столешницу", () => {
    const doc = hall([table()]);
    // Повёрнут спинкой к столу: спинка (47–95 см) заходит под столешницу (72–76 см).
    expectCode(doc, item("c", "chair_banquet", 1200, 700, { rotationDeg: 180 }), "OVERLAP");
  });
  it("ковёр под столом — можно; два ковра внахлёст — нельзя", () => {
    const doc = hall([table(), item("r1", "rug_round", 1200, 800)]);
    expectCode(doc, table(1200, 800), null);
    expectCode(doc, item("r2", "rug_round", 1350, 800), "OVERLAP");
  });
  it("ваза на столе не конфликтует со столом", () => {
    expectCode(hall([table()]), item("v", "vase_small", 1150, 780, { yCm: 76, supportId: "t1" }), null);
  });
  it("стол на сцене — можно (сцена — опорная платформа)", () => {
    const doc = hall([item("st", "stage", 1200, 400)]);
    expectCode(doc, table(1200, 400, { yCm: 60, supportId: "st" }), null);
    expectCode(doc, table(1200, 400, { yCm: 0 }), "OVERLAP");
  });
  it("стол на колонне — нельзя", () => {
    expectCode(hall(), table(620, 800), "OVERLAP");
  });
  it("в сообщении названа помеха", () => {
    const r = check(hall([table()]), item("t2", "table_round_8", 1300, 800));
    expect(r.messageRu).toContain("Стол круглый на 8");
    expect(r.conflictIds).toEqual(["t1"]);
  });
});

describe("TOO_LOW (гирлянда)", () => {
  const garland = (sag: number) =>
    item("g", "garland_lights", 0, 0, {
      span: { a: { kind: "point", xCm: 100, zCm: 100, yCm: 350 }, b: { kind: "point", xCm: 900, zCm: 100, yCm: 350 }, sagCm: sag },
    });
  it("висит не ниже 2 м — можно, провисает ниже — нельзя", () => {
    expectCode(hall(), garland(150), null);
    expectCode(hall(), garland(160), "TOO_LOW");
  });
  it("точка выше потолка и крепление к несуществующей стойке", () => {
    expectCode(hall(), { ...garland(0), span: { ...garland(0).span!, a: { kind: "point", xCm: 100, zCm: 100, yCm: 500 } } }, "ABOVE_CEILING");
    expectCode(hall(), { ...garland(0), span: { ...garland(0).span!, a: { kind: "item", itemId: "нет" } } }, "NO_SUPPORT");
  });
  it("гирлянда над столами не конфликтует с ними", () => {
    expectCode(hall([table(500, 100)]), garland(100), null);
  });
});

describe("BAD_DATA", () => {
  it("масштаб вне пределов карточки", () => {
    expectCode(hall(), table(1200, 800, { scale: 1.5 }), "BAD_DATA");
    expectCode(hall(), item("c", "chair_banquet", 1200, 800, { scale: 1.1 }), "BAD_DATA");
  });
  it("способ установки не совпадает с карточкой", () => {
    expectCode(hall(), table(1200, 800, { mount: "ceiling" }), "BAD_DATA");
  });
  it("нечисловые координаты", () => {
    expectCode(hall(), table(Number.NaN, 800), "BAD_DATA");
  });
});

describe("неизвестная модель и проверка всех объектов", () => {
  it("объект с неизвестной моделью не запрещается и другим не мешает", () => {
    const ghost = item("x", "table_round_8", 1200, 800, { catalogId: "deleted_model" });
    expectCode(hall(), ghost, null);
    expectCode(hall([ghost]), table(), null);
  });
  it("после уменьшения зала находит стол, оказавшийся за стеной (AC-10)", () => {
    const doc = hall([table(2200, 800), item("c", "chair_banquet", 500, 500)]);
    const smaller = { ...doc, space: { ...HALL, outline: [[0, 0], [2000, 0], [2000, 1600], [0, 1600]] as [number, number][] } };
    const bad = validateAllItems({ doc: smaller, catalog: CAT });
    expect([...bad.keys()]).toEqual(["t1"]);
    expect(bad.get("t1")!.code).toBe("OUT_OF_SPACE");
  });
});
