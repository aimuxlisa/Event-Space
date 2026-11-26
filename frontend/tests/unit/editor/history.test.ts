/** Команды и история (TASKS 4.5, AC-09). */
import { describe, expect, it } from "vitest";
import { addItems, moveItems, removeItems, sceneCheck, setSpace, updateItems, withDependents } from "../../../src/editor/commands/commands";
import { createHistory, execute, redo, redoLabel, undo, undoLabel, type HistoryState } from "../../../src/editor/commands/history";
import { useProjectStore } from "../../../src/editor/store/projectStore";
import { CAT, HALL, item, scene } from "./fixtures";

const check = sceneCheck(CAT);
const ok = (_h: HistoryState, r: ReturnType<typeof execute>): HistoryState => {
  expect(r.ok ? "" : r.message).toBe("");
  return r.history;
};

describe("история", () => {
  it("20 действий → 20 отмен возвращают исходный документ, 20 повторов — итоговый (AC-09)", () => {
    const start = scene(HALL);
    let h = createHistory(start);
    h = ok(h, execute(h, addItems([item("t1", "table_round_8", 1200, 800)]), check));
    for (let i = 0; i < 19; i++) h = ok(h, execute(h, moveItems(["t1"], 5, 0), check));
    const final = h.present;
    expect(h.past).toHaveLength(20);
    expect(final.items[0]!.xCm).toBe(1295);
    for (let i = 0; i < 20; i++) h = undo(h);
    expect(h.present).toBe(start);
    expect(h.present).toEqual(start);
    for (let i = 0; i < 20; i++) h = redo(h);
    expect(h.present).toBe(final);
  });

  it("недопустимая команда не меняет документ и историю", () => {
    let h = createHistory(scene(HALL));
    h = ok(h, execute(h, addItems([item("t1", "table_round_8", 1200, 800)]), check));
    const before = h;
    const r = execute(h, moveItems(["t1"], 2000, 0), check);
    expect(r.ok).toBe(false);
    expect(r.ok ? null : r.code).toBe("OUT_OF_SPACE");
    expect(r.history).toBe(before);
  });

  it("новое действие после отмены очищает повтор", () => {
    let h = createHistory(scene(HALL));
    h = ok(h, execute(h, addItems([item("t1", "table_round_8", 1200, 800)]), check));
    h = ok(h, execute(h, moveItems(["t1"], 10, 0), check));
    h = undo(h);
    expect(redoLabel(h)).toBe("Переместить");
    h = ok(h, execute(h, moveItems(["t1"], 0, 10), check));
    expect(h.future).toHaveLength(0);
    expect(undoLabel(h)).toBe("Переместить");
  });

  it("история хранит не больше 200 шагов", () => {
    let h = createHistory(scene(HALL));
    h = ok(h, execute(h, addItems([item("t1", "table_round_8", 600, 400)]), check));
    for (let i = 0; i < 250; i++) h = ok(h, execute(h, moveItems(["t1"], i % 2 ? -1 : 1, 0), check));
    expect(h.past).toHaveLength(200);
  });

  it("отмена и повтор на пустой истории ничего не делают", () => {
    const h = createHistory(scene(HALL));
    expect(undo(h)).toBe(h);
    expect(redo(h)).toBe(h);
  });

  it("команда без изменений не создаёт шаг", () => {
    let h = createHistory(scene(HALL));
    h = ok(h, execute(h, addItems([item("t1", "table_round_8", 1200, 800)]), check));
    h = ok(h, execute(h, updateItems([], "Ничего"), check));
    expect(h.past).toHaveLength(1);
  });
});

describe("команды", () => {
  it("перенос стола переносит и вазу на нём", () => {
    let h = createHistory(scene(HALL, [item("t1", "table_round_8", 1200, 800), item("v", "vase_small", 1200, 800, { yCm: 76, supportId: "t1" })]));
    h = ok(h, execute(h, moveItems(["t1"], 100, 50), check));
    expect(h.present.items.map((i) => [i.xCm, i.zCm])).toEqual([
      [1300, 850],
      [1300, 850],
    ]);
  });

  it("удаление стола удаляет вазу и гирлянду на нём — одним шагом", () => {
    const doc = scene(HALL, [
      item("t1", "table_round_8", 1200, 800),
      item("v", "vase_small", 1200, 800, { yCm: 76, supportId: "t1" }),
      item("g", "garland_lights", 0, 0, { span: { a: { kind: "item", itemId: "t1" }, b: { kind: "point", xCm: 100, zCm: 100, yCm: 400 }, sagCm: 0 } }),
      item("c", "chair_banquet", 500, 500),
    ]);
    const rm = removeItems(doc, ["t1"]);
    expect(rm.removed).toBe(3);
    expect(rm.dependents).toBe(2);
    expect(rm.command.label).toBe("Удалить 3 объекта");
    let h = createHistory(doc);
    h = ok(h, execute(h, rm.command, check));
    expect(h.present.items.map((i) => i.id)).toEqual(["c"]);
    expect(undo(h).present).toBe(doc);
  });

  it("зависимые объекты ищутся рекурсивно", () => {
    const doc = scene(HALL, [item("a", "stage", 0, 0), item("b", "table_round_8", 0, 0, { supportId: "a" }), item("c", "vase_small", 0, 0, { supportId: "b" })]);
    expect([...withDependents(doc, ["a"])].sort()).toEqual(["a", "b", "c"]);
  });

  it("добавление объекта с занятым id отклоняется", () => {
    let h = createHistory(scene(HALL));
    h = ok(h, execute(h, addItems([item("t1", "table_round_8", 1200, 800)]), check));
    const r = execute(h, addItems([item("t1", "table_round_8", 600, 400)]), check);
    expect(r.ok).toBe(false);
  });

  it("изменение пространства проверяет все объекты и применяется целиком (AC-10)", () => {
    let h = createHistory(scene(HALL, [item("t1", "table_round_8", 2200, 800), item("t2", "table_round_8", 600, 300)]));
    const smaller = { ...HALL, outline: [[0, 0], [2000, 0], [2000, 1600], [0, 1600]] as [number, number][] };
    const r = execute(h, setSpace(smaller), check);
    expect(r.ok).toBe(false);
    expect(r.ok ? "" : r.message).toContain("Стол круглый на 8 выходит за пределы");
    expect(r.history.present.space).toBe(HALL);
    // Без мешающего стола — применяется.
    h = ok(h, execute(h, removeItems(h.present, ["t1"]).command, check));
    h = ok(h, execute(h, setSpace(smaller), check));
    expect(h.present.space.outline[1]).toEqual([2000, 0]);
  });

  it("нарушение схемы ловится проверкой", () => {
    const h = createHistory(scene(HALL, [item("t1", "table_round_8", 1200, 800)]));
    const r = execute(h, updateItems([{ id: "t1", patch: { layerId: "нет-такого" } }], "Слой"), check);
    expect(r.ok).toBe(false);
  });
});

describe("хранилище проекта", () => {
  it("run, undo, redo", () => {
    const s = useProjectStore.getState();
    s.load("p1", scene(HALL), 1, CAT);
    expect(useProjectStore.getState().run(addItems([item("t1", "table_round_8", 1200, 800)]))?.ok).toBe(true);
    expect(useProjectStore.getState().history!.present.items).toHaveLength(1);
    useProjectStore.getState().undo();
    expect(useProjectStore.getState().history!.present.items).toHaveLength(0);
    useProjectStore.getState().redo();
    expect(useProjectStore.getState().history!.present.items).toHaveLength(1);
    expect(useProjectStore.getState().run(moveItems(["t1"], 5000, 0))?.ok).toBe(false);
    expect(useProjectStore.getState().history!.present.items[0]!.xCm).toBe(1200);
  });
});
