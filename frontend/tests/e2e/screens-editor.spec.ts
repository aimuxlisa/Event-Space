import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { E2E_URL } from "../../playwright.config";

/** Снимки редактора: SCREENS=1 npx playwright test screens-editor --project=chrome */
test.skip(!process.env.SCREENS, "снимки делаются только по запросу (SCREENS=1)");
const here = dirname(fileURLToPath(import.meta.url));
const out = (n: string) => resolve(here, "../../../docs/screens", n);

test("оформленный зал", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const origin = { Origin: E2E_URL };
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.request.post("/api/auth/register", { data: { name: "Анна", email: `shot-${Date.now()}@example.com`, password: "надёжный-пароль-1" }, headers: origin });
  let n = 0;
  const it = (catalogId: string, x: number, z: number, extra: Record<string, unknown> = {}) => ({
    id: `i${n++}`, catalogId, assetVersion: 1, xCm: x, zCm: z, yCm: 0, rotationDeg: 0, scale: 1, mount: "floor", supportId: null, wallEdge: null,
    materials: {}, layerId: "main", groupId: null, light: null, span: null, ...extra,
  });
  const lamp = { on: true, color: "#ffdcaa", intensity: 1 };
  const items = [
    it("dance_floor", 600, 450, { mount: "covering" }),
    it("carpet_runner", 600, 760, { mount: "covering", scale: 0.6 }),
    it("arch_flower", 600, 170),
    it("table_round_8", 220, 250, { materials: { cloth: "#f2a7c3" } }),
    it("table_round_8", 980, 250),
    it("ph_round_wooden_table_01", 220, 650),
    it("ph_dining_table", 960, 650),
    it("ph_gallinera_chair", 220, 130),
    it("ph_gallinera_chair", 220, 375, { rotationDeg: 180 }),
    it("ph_dining_chair_02", 980, 375, { rotationDeg: 180 }),
    it("ph_modern_arm_chair_01", 450, 300, { rotationDeg: 40 }),
    it("ph_sofa_02", 600, 840),
    it("ph_potted_plant_01", 80, 80),
    it("flower_column", 420, 150),
    it("flower_column", 780, 150),
    it("balloons", 1110, 90),
    it("ph_ceramic_vase_01", 980, 250, { mount: "surface", yCm: 76, supportId: "i4" }),
    it("bouquet", 220, 250, { mount: "surface", yCm: 76, supportId: "i3" }),
    it("ph_carrot_cake", 960, 650, { mount: "surface", yCm: 88, supportId: "i6" }),
    it("ph_chandelier_01", 600, 450, { mount: "ceiling", yCm: 320, light: lamp }),
    it("curtain", 8, 450, { mount: "wall", wallEdge: 3, rotationDeg: 270 }),
    it("ph_fancy_picture_frame_01", 400, 1, { mount: "wall", wallEdge: 0, yCm: 150 }),
  ];
  const scene = {
    schemaVersion: 1,
    space: {
      kind: "indoor", type: "banquet_hall", outline: [[0, 0], [1200, 0], [1200, 900], [0, 900]], heightCm: 400,
      edges: Array.from({ length: 4 }, () => ({ type: "wall", materialId: "paint_white" })),
      floor: { materialId: "parquet_oak" },
      openings: [
        { id: "w1", kind: "window", edge: 1, offsetCm: 250, widthCm: 300, heightCm: 220, sillCm: 80 },
        { id: "d1", kind: "door", edge: 0, offsetCm: 900, widthCm: 140, heightCm: 240, sillCm: 0 },
      ],
      obstacles: [], terrain: null,
    },
    items, layers: [{ id: "main", name: "Основной", visible: true, locked: false }], groups: [],
    environment: { timeOfDay: 13, preset: "day" }, event: { guests: 16, seating: "banquet" },
  };
  const res = await page.request.post("/api/projects", { data: { name: "Свадьба в зале", scene }, headers: origin });
  expect(res.status(), await res.text()).toBe(201);
  await page.goto(`/editor/${(await res.json()).id}`);
  await expect(page.locator('[data-testid="scene3d"] canvas')).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(3000);
  await page.screenshot({ path: out("editor-day-1600.png") });
  await page.getByRole("radio", { name: "Вечер" }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out("editor-evening-1600.png") });
  expect(errors).toEqual([]);
});
