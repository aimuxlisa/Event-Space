import { expect, test, type Page } from "@playwright/test";
import { E2E_URL } from "../../playwright.config";

async function openEditor(page: Page, name = "Зал для проверки") {
  const email = `ed-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const origin = { Origin: E2E_URL };
  expect((await page.request.post("/api/auth/register", { data: { name: "Анна", email, password: "надёжный-пароль-1" }, headers: origin })).status()).toBe(201);
  const scene = {
    schemaVersion: 1,
    space: {
      kind: "indoor", type: "banquet_hall", outline: [[0, 0], [1000, 0], [1000, 800], [0, 800]], heightCm: 350,
      edges: Array.from({ length: 4 }, () => ({ type: "wall", materialId: "paint_white" })),
      floor: { materialId: "parquet_oak" },
      openings: [{ id: "door", kind: "door", edge: 0, offsetCm: 100, widthCm: 120, heightCm: 220, sillCm: 0 }],
      obstacles: [], terrain: null,
    },
    items: [],
    layers: [{ id: "main", name: "Основной", visible: true, locked: false }],
    groups: [],
    environment: { timeOfDay: 13, preset: "day" },
    event: { guests: 8, seating: "banquet" },
  };
  const res = await page.request.post("/api/projects", { data: { name, scene }, headers: origin });
  expect(res.status()).toBe(201);
  const { id } = await res.json();
  await page.goto(`/editor/${id}`);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.locator('[data-testid="plan-preview"]')).toBeVisible();
  return id as string;
}

/** Экранные координаты точки плана (см). */
async function planPoint(page: Page, x: number, z: number) {
  return page.locator('[data-testid="plan-preview"]').evaluate((el, [px, pz]) => {
    const p = new DOMPoint(px, pz).matrixTransform((el as unknown as SVGSVGElement).getScreenCTM()!);
    return { x: p.x, y: p.y };
  }, [x, z] as const);
}

async function dragFromCatalog(page: Page, catalogId: string, x: number, z: number) {
  const card = page.locator(`[data-catalog="${catalogId}"]`);
  await card.scrollIntoViewIfNeeded();
  const box = (await card.boundingBox())!;
  const to = await planPoint(page, x, z);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

const saved = (page: Page) => expect(page.getByTestId("save-status")).toHaveText("Сохранено", { timeout: 10_000 });
const items = (page: Page, id: string) => page.locator(`[data-item="${id}"]`);

test("перетаскивание из каталога, поворот, отмена, сохранение после перезагрузки", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openEditor(page);
  await page.getByPlaceholder("Найти предмет").fill("круглый на 8");
  await dragFromCatalog(page, "table_round_8", 500, 400);
  await expect(items(page, "table_round_8")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Стол круглый на 8 персон" })).toBeVisible();
  await expect(page.getByLabel("Слева")).toHaveValue("500");

  await page.keyboard.press("r");
  await expect(page.getByLabel("Угол")).toHaveValue("15");
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.getByLabel("Слева")).toHaveValue("510");
  await page.keyboard.press("Control+z");
  await expect(page.getByLabel("Слева")).toHaveValue("500");

  await page.keyboard.press("Control+d");
  await expect(items(page, "table_round_8")).toHaveCount(2);
  await page.keyboard.press("Delete");
  await expect(items(page, "table_round_8")).toHaveCount(1);

  await saved(page);
  await page.reload();
  await expect(items(page, "table_round_8")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("запрещённое место: причина показана, предмет не ставится и не сдвигается", async ({ page }) => {
  await openEditor(page);
  await dragFromCatalog(page, "table_round_8", 160, 100);
  await expect(page.getByRole("alert")).toContainText("загораживает проход");
  await expect(items(page, "table_round_8")).toHaveCount(0);

  await dragFromCatalog(page, "table_round_8", 600, 500);
  await expect(items(page, "table_round_8")).toHaveCount(1);
  const from = await planPoint(page, 600, 500);
  const out = await planPoint(page, 990, 500);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(out.x, out.y, { steps: 8 });
  await expect(page.locator('[data-state="bad"]')).toHaveCount(1);
  await page.mouse.up();
  await expect(page.getByRole("alert")).toContainText("выходит за пределы");
  await expect(page.getByLabel("Слева")).toHaveValue("600");
});

test("реальная модель, ваза на столе, удаление вместе с опорой", async ({ page }) => {
  await openEditor(page);
  const loaded = page.waitForResponse((r) => r.url().endsWith("/models/dining_table.glb") && r.ok());
  await dragFromCatalog(page, "ph_dining_table", 500, 450);
  await loaded;
  await dragFromCatalog(page, "ph_ceramic_vase_01", 500, 450);
  await expect(items(page, "ph_ceramic_vase_01")).toHaveCount(1);
  // Клик по столу рядом с вазой выбирает стол.
  const p = await planPoint(page, 580, 450);
  await page.mouse.click(p.x, p.y);
  await page.keyboard.press("Delete");
  await expect(page.locator("[data-item]")).toHaveCount(0);
  await expect(page.getByRole("alert")).toContainText("Удалено вместе с опорой: 1");
});

test("поставить щелчком в 3D, отделка пола и время суток", async ({ page }) => {
  await openEditor(page);
  await page.getByRole("radio", { name: "3D" , exact: true }).click();
  const canvas = page.locator('[data-testid="scene3d"] canvas');
  await expect(canvas).toBeVisible();
  await page.locator('[data-catalog="chair_banquet"]').click();
  const box = (await canvas.boundingBox())!;
  await page.waitForTimeout(500);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.55);
  await expect(page.getByRole("heading", { name: "Стул банкетный" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByLabel("Покрытие пола").selectOption("marble_white");
  await page.getByRole("radio", { name: "Ночь" }).click();
  await expect(page.getByText("23:00")).toBeVisible();
  await saved(page);
  await page.reload();
  await expect(page.getByLabel("Покрытие пола")).toHaveValue("marble_white");
  await expect(page.getByText("23:00")).toBeVisible();
});

test("конфликт ревизий не затирает чужое сохранение", async ({ page }) => {
  const id = await openEditor(page);
  const cur = await (await page.request.get(`/api/projects/${id}/scene`)).json();
  expect((await page.request.put(`/api/projects/${id}/scene`, { data: { baseRevision: cur.revision, scene: cur.scene }, headers: { Origin: E2E_URL } })).ok()).toBe(true);
  await dragFromCatalog(page, "table_round_8", 500, 400);
  await expect(page.getByTestId("save-status")).toContainText("Конфликт", { timeout: 10_000 });
  await page.getByRole("button", { name: "Загрузить свежую версию" }).click();
  await saved(page);
  await expect(items(page, "table_round_8")).toHaveCount(0);
});
