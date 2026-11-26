import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { emptyScene, LIMITS, parseScene } from "../../../src/editor/domain/scene";

/** Общие примеры shared/fixtures/scene: сервер проверяет те же файлы (tests/test_scene_schema.py). */
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../shared/fixtures/scene");
const load = (sub: string) =>
  readdirSync(join(root, sub))
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const raw = readFileSync(join(root, sub, f), "utf8");
      return [f, JSON.parse(raw), Buffer.byteLength(raw)] as const;
    });

describe("общие примеры документа сцены", () => {
  const valid = load("valid");
  const invalid = load("invalid");

  it("примеры на месте", () => {
    expect(valid.length).toBeGreaterThanOrEqual(4);
    expect(invalid.length).toBeGreaterThanOrEqual(40);
  });

  it.each(valid)("принимается: %s", (_name, doc, bytes) => {
    const r = parseScene(doc, bytes);
    expect(r.ok ? [] : r.issues).toEqual([]);
  });

  it.each(invalid)("отклоняется: %s", (_name, doc, bytes) => {
    expect(parseScene(doc, bytes).ok).toBe(false);
  });
});

it("документ больше 2 МБ отклоняется до разбора", () => {
  const r = parseScene({}, LIMITS.docBytesMax + 1);
  expect(r.ok).toBe(false);
});

it("пустая сцена проходит схему", () => {
  const doc = emptyScene({
    kind: "indoor",
    type: "room",
    outline: [
      [0, 0],
      [400, 0],
      [400, 500],
      [0, 500],
    ],
    heightCm: 270,
    edges: Array.from({ length: 4 }, () => ({ type: "wall" as const, materialId: null })),
    floor: { materialId: "laminate_light" },
    openings: [],
    obstacles: [],
    terrain: null,
  });
  expect(parseScene(doc).ok).toBe(true);
});
