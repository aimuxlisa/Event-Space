import { expect, test, type Page } from "@playwright/test";
import { E2E_URL } from "../../playwright.config";

const PASSWORD = "надёжный-пароль-1";

async function newUser(page: Page) {
  const email = `wiz-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  await page.goto("/register");
  await page.getByLabel("Имя").fill("Анна");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page).toHaveURL("/onboarding");
  await expect(page.getByRole("heading", { name: "Что за место?" })).toBeVisible();
}

const next = (page: Page) => page.getByRole("button", { name: "Дальше →" }).click();
const heading = (page: Page, name: string) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

test("двор для гендер-пати: от регистрации до проекта (AC-03)", async ({ page }) => {
  await newUser(page);
  await expect(page.getByText("Шаг 1 из 8")).toBeVisible();

  await next(page);
  await expect(page.getByRole("alert").filter({ hasText: "Выберите, что за место" })).toBeVisible();

  await page.getByRole("button", { name: /^Двор/ }).click();
  await next(page);
  await heading(page, "Что за событие?");
  await page.getByRole("button", { name: /^Гендер-пати/ }).click();
  await next(page);
  await heading(page, "Какой формы пространство?");
  await next(page);

  await heading(page, "Какие размеры?");
  await page.getByRole("radio", { name: "Свои" }).click();
  await page.getByLabel("Длина (по горизонтали плана)").fill("10");
  await page.getByLabel("Ширина (по вертикали плана)").fill("15");
  await page.getByLabel("Ширина (по вертикали плана)").press("Tab");
  await expect(page.getByTestId("plan-area")).toHaveText("150 м²");

  // «Назад» не теряет введённое.
  await page.getByRole("button", { name: "← Назад" }).click();
  await heading(page, "Какой формы пространство?");
  await next(page);
  await expect(page.getByLabel("Длина (по горизонтали плана)")).toHaveValue("10");
  await expect(page.getByLabel("Ширина (по вертикали плана)")).toHaveValue("15");

  await next(page);
  await heading(page, "Пол или покрытие");
  await expect(page.getByRole("button", { name: /^Газон/ })).toHaveAttribute("aria-pressed", "true");
  await next(page);
  await heading(page, "Стены и границы");
  await page.getByRole("radio", { name: "Живая изгородь" }).click();
  await next(page);

  await heading(page, "Проёмы и особенности");
  await page.getByRole("button", { name: "Бассейн" }).click();
  await expect(page.locator('[data-obstacle="pool"]')).toHaveCount(1);
  await next(page);

  await heading(page, "Гости и название");
  await expect(page.getByLabel("Название проекта")).toHaveValue("Гендер-пати — двор");
  await page.getByLabel("Сколько гостей").fill("40");
  await page.getByLabel("Сколько гостей").press("Tab");
  await page.getByLabel("Дата мероприятия").fill("2027-05-20");
  await page.getByRole("button", { name: "Создать пространство" }).click();

  await expect(page).toHaveURL(/\/editor\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "Гендер-пати — двор" })).toBeVisible();
  await expect(page.getByText("150 м²", { exact: true })).toBeVisible();
  await expect(page.getByText("20 мая 2027 г.")).toBeVisible();
  await expect(page.locator('[data-obstacle="pool"]')).toHaveCount(1);

  await page.getByRole("link", { name: "← Мои проекты" }).click();
  await expect(page.getByRole("heading", { name: "Мои проекты" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Гендер-пати — двор" })).toBeVisible();
});

test("черновик опроса переживает перезагрузку страницы", async ({ page }) => {
  await newUser(page);
  await page.getByRole("button", { name: /^Банкетный зал/ }).click();
  await next(page);
  await page.getByRole("button", { name: /^Свадьба/ }).click();
  await next(page);
  await page.reload();
  await heading(page, "Какой формы пространство?");
  await page.getByRole("button", { name: "← Назад" }).click();
  await expect(page.getByRole("button", { name: /^Свадьба/ })).toHaveAttribute("aria-pressed", "true");
});

test("многоугольник с пересекающимися сторонами не пропускается (5.5)", async ({ page }) => {
  await newUser(page);
  await page.getByRole("button", { name: /^Комната/ }).click();
  await next(page);
  await next(page);
  await page.getByRole("button", { name: /^По точкам/ }).click();
  await next(page);
  // Точки по умолчанию: (0;0) (8;0) (10;6) (0;6). Делаем «бабочку».
  await page.getByLabel("Точка 2: X").fill("10");
  await page.getByLabel("Точка 2: Y").fill("6");
  await page.getByLabel("Точка 3: X").fill("8");
  await page.getByLabel("Точка 3: Y").fill("0");
  await page.getByLabel("Точка 3: Y").press("Tab");
  await next(page);
  await expect(page.getByRole("alert").filter({ hasText: "Стороны контура пересекаются" })).toBeVisible();
  await heading(page, "Какие размеры?");
});

test("зал с дверью, окном и колонной; ошибка проёма видна и не пускает дальше (AC-04)", async ({ page }) => {
  await newUser(page);
  await page.getByRole("button", { name: /^Банкетный зал/ }).click();
  for (const title of ["Что за событие?", "Какой формы пространство?", "Какие размеры?", "Пол или покрытие", "Стены и границы", "Проёмы и особенности"]) {
    await next(page);
    await heading(page, title);
  }
  await page.getByRole("button", { name: "Дверь" }).click();
  await page.getByRole("button", { name: "Окно" }).click();
  await page.getByRole("button", { name: "Колонна" }).click();
  await expect(page.locator('[data-opening="door"]')).toHaveCount(1);
  await expect(page.locator('[data-opening="window"]')).toHaveCount(1);
  await expect(page.locator('[data-obstacle="column"]')).toHaveCount(1);

  // Новые проёмы ставятся на разные свободные стороны и не пересекаются.
  await expect(page.getByText("Дверь пересекается")).toHaveCount(0);
  // Дверь стоит на самой длинной стороне (24 м); уводим её за край.
  const offset = page.getByLabel("Отступ от начала стороны").first();
  await offset.fill("23,5");
  await offset.press("Tab");
  await expect(page.getByRole("alert").filter({ hasText: "Дверь выходит за стену" }).first()).toBeVisible();
  await next(page);
  await heading(page, "Проёмы и особенности");

  await offset.fill("2");
  await offset.press("Tab");
  await next(page);
  await heading(page, "Гости и название");
});

test("изменение пространства: конфликт с мебелью показан, затем исправлен (5.7, AC-10)", async ({ page }) => {
  await newUser(page);
  const scene = {
    schemaVersion: 1,
    space: {
      kind: "indoor",
      type: "banquet_hall",
      outline: [
        [0, 0],
        [2000, 0],
        [2000, 1200],
        [0, 1200],
      ],
      heightCm: 400,
      edges: Array.from({ length: 4 }, () => ({ type: "wall", materialId: "paint_white" })),
      floor: { materialId: "parquet_oak" },
      openings: [],
      obstacles: [],
      terrain: null,
    },
    items: [
      {
        id: "t1", catalogId: "table_round_8", assetVersion: 1, xCm: 1800, zCm: 600, yCm: 0, rotationDeg: 0, scale: 1,
        mount: "floor", supportId: null, wallEdge: null, materials: {}, layerId: "main", groupId: null, light: null, span: null,
      },
    ],
    layers: [{ id: "main", name: "Основной", visible: true, locked: false }],
    groups: [],
    environment: { timeOfDay: 13, preset: "day" },
    event: { guests: 80, seating: "banquet" },
  };
  const res = await page.request.post("/api/projects", { data: { name: "Зал с мебелью", scene }, headers: { Origin: E2E_URL } });
  expect(res.status()).toBe(201);
  const { id } = await res.json();

  await page.goto(`/editor/${id}`);
  await expect(page.getByText("240 м²", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Изменить пространство" }).click();
  await expect(page.getByText("Шаг 1 из 5")).toBeVisible();
  await heading(page, "Какой формы пространство?");
  await next(page);
  await page.getByLabel("Длина (по горизонтали плана)").fill("17");
  await page.getByLabel("Длина (по горизонтали плана)").press("Tab");
  for (const title of ["Пол или покрытие", "Стены и границы", "Проёмы и особенности"]) {
    await next(page);
    await heading(page, title);
  }
  await page.getByRole("button", { name: "Сохранить изменения" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Изменение не применено: Стол круглый на 8 персон выходит за пределы" })).toBeVisible();

  // Размер, при котором стол помещается.
  for (const title of ["Стены и границы", "Пол или покрытие", "Какие размеры?"]) {
    await page.getByRole("button", { name: "← Назад" }).click();
    await heading(page, title);
  }
  await page.getByLabel("Длина (по горизонтали плана)").fill("19");
  await page.getByLabel("Длина (по горизонтали плана)").press("Tab");
  for (const title of ["Пол или покрытие", "Стены и границы", "Проёмы и особенности"]) {
    await next(page);
    await heading(page, title);
  }
  await page.getByRole("button", { name: "Сохранить изменения" }).click();
  await expect(page).toHaveURL(`/editor/${id}`);
  await expect(page.getByText("228 м²", { exact: true })).toBeVisible();
});
