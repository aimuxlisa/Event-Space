/** Установка под курсором (общая для плана и 3D) и каталог. */
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CATALOG, CATALOG_BY_ID, CATALOG_INDEX } from "../../../src/catalog/geometry";
import { sceneSchema, type SceneDoc } from "../../../src/editor/domain/scene";
import { validatePlacement } from "../../../src/editor/geometry/placement";
import { newItem, placeAt, type Pointer } from "../../../src/editor/interaction/snap";
import { lightingForTime } from "../../../src/editor/scene3d/lighting";
import { HALL, scene, YARD } from "./fixtures";

const publicDir = resolve(dirname(fileURLToPath(import.meta.url)), "../../../public");

function put(doc: SceneDoc, catalogId: string, p: Pointer, id = "x") {
  return placeAt(doc, CATALOG_INDEX, newItem(CATALOG_BY_ID.get(catalogId)!, id, "main"), p);
}
const result = (doc: SceneDoc, item: ReturnType<typeof put>) => validatePlacement({ doc, catalog: CATALOG_INDEX }, item);

describe("установка под курсором", () => {
  it("на пол с привязкой 5 см, без привязки — до сантиметра", () => {
    expect(put(scene(HALL), "table_round_8", { x: 1202, z: 798 })).toMatchObject({ xCm: 1200, zCm: 800, yCm: 0 });
    expect(put(scene(HALL), "table_round_8", { x: 1202, z: 798, free: true })).toMatchObject({ xCm: 1202, zCm: 798 });
  });

  it("настенный предмет прилипает к ближайшей стене лицом внутрь — на всех четырёх", () => {
    for (const p of [{ x: 1200, z: 20 }, { x: 2390, z: 1200 }, { x: 1200, z: 1590 }, { x: 15, z: 800 }]) {
      const item = put(scene(HALL), "picture", p);
      expect(result(scene(HALL), item), JSON.stringify(item)).toMatchObject({ valid: true });
    }
  });

  it("3D передаёт сторону и высоту: картина встаёт на указанную высоту и не выше потолка", () => {
    const item = put(scene(HALL), "picture", { x: 1200, z: 0, wall: { edge: 0, y: 230 } });
    expect(item).toMatchObject({ wallEdge: 0, yCm: 200 });
    expect(put(scene(HALL), "picture", { x: 1200, z: 0, wall: { edge: 0, y: 900 } }).yCm).toBe(450 - 60);
  });

  it("люстра крепится к потолку", () => {
    const item = put(scene(HALL), "chandelier_crystal", { x: 1200, z: 800 });
    expect(item.yCm).toBe(450 - 120);
    expect(result(scene(HALL), item).valid).toBe(true);
  });

  it("ваза встаёт на стол под курсором, мимо стола — без опоры и с отказом", () => {
    const table = put(scene(HALL), "table_round_8", { x: 1200, z: 800 }, "t");
    const doc = scene(HALL, [table]);
    const on = put(doc, "ph_ceramic_vase_01", { x: 1210, z: 805 });
    expect(on).toMatchObject({ supportId: "t", yCm: 76 });
    expect(result(doc, on).valid).toBe(true);
    const off = put(doc, "ph_ceramic_vase_01", { x: 400, z: 400 });
    expect(off.supportId).toBeNull();
    expect(result(doc, off).code).toBe("NO_SUPPORT");
  });

  it("на склоне предмет стоит на высоте земли", () => {
    expect(put(scene(YARD), "bush", { x: 1200, z: 200 }).yCm).toBe(60);
  });
});

describe("каталог", () => {
  it("идентификаторы уникальны, размеры положительны, документ с каждым предметом проходит схему", () => {
    expect(new Set(CATALOG.map((e) => e.id)).size).toBe(CATALOG.length);
    expect(CATALOG.length).toBeGreaterThanOrEqual(60);
    for (const e of CATALOG) {
      expect(Math.min(e.sizeCm.w, e.sizeCm.d, e.sizeCm.h), e.id).toBeGreaterThan(0);
      let item = newItem(e, "x", "main");
      if (e.mount === "surface") item = { ...item, supportId: "t" };
      if (e.mount === "wall") item = { ...item, wallEdge: 0 };
      const base = newItem(CATALOG_BY_ID.get("table_round_8")!, "t", "main");
      expect(sceneSchema.safeParse(scene(HALL, [base, item])).success, e.id).toBe(true);
    }
  });

  it("у каждой модели есть файл и миниатюра", () => {
    const models = CATALOG.filter((e) => e.model);
    expect(models.length).toBeGreaterThanOrEqual(38);
    for (const e of models) {
      expect(existsSync(publicDir + e.model!.url), e.model!.url).toBe(true);
      expect(existsSync(publicDir + e.model!.preview), e.model!.preview).toBe(true);
    }
  });
});

it("свет: днём солнце ярче вечернего, ночью темно", () => {
  const [day, evening, night] = [13, 19, 23].map(lightingForTime);
  expect(day!.sunIntensity).toBeGreaterThan(evening!.sunIntensity);
  expect(evening!.sunIntensity).toBeGreaterThan(night!.sunIntensity);
  expect(night!.night).toBe(true);
});
