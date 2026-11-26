import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

/** Снимки опроса для отчёта по этапу 5: SCREENS=1 npx playwright test screens-stage5 --project=chrome */
test.skip(!process.env.SCREENS, "снимки делаются только по запросу (SCREENS=1)");

const here = dirname(fileURLToPath(import.meta.url));
const out = (name: string) => resolve(here, "../../../docs/screens", name);

test("снимки опроса и страницы проекта", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/register");
  await page.getByLabel("Имя").fill("Анна");
  await page.getByLabel("Email").fill(`shot5-${Date.now()}@example.com`);
  await page.getByLabel("Пароль", { exact: true }).fill("надёжный-пароль-1");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page).toHaveURL("/onboarding");
  await page.getByRole("button", { name: /^Банкетный зал/ }).click();
  await page.screenshot({ path: out("stage5-step1-place-1366.png") });
  const next = async (title: string) => {
    await page.getByRole("button", { name: "Дальше →" }).click();
    await page.getByRole("heading", { level: 1, name: title }).waitFor();
  };
  await next("Что за событие?");
  await page.getByRole("button", { name: /^Свадьба/ }).click();
  await next("Какой формы пространство?");
  await page.getByRole("button", { name: /^Г-образная/ }).click();
  await next("Какие размеры?");
  await page.screenshot({ path: out("stage5-step4-size-1366.png") });
  await next("Пол или покрытие");
  await next("Стены и границы");
  await next("Проёмы и особенности");
  await page.getByRole("button", { name: "Дверь" }).click();
  await page.getByRole("button", { name: "Окно" }).click();
  await page.getByRole("button", { name: "Колонна" }).click();
  await page.screenshot({ path: out("stage5-step7-features-1366.png"), fullPage: true });
  await next("Гости и название");
  await page.getByLabel("Сколько гостей").fill("150");
  await page.getByRole("button", { name: "Создать пространство" }).click();
  await expect(page).toHaveURL(/\/editor\//);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.screenshot({ path: out("stage5-project-1366.png") });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/onboarding");
  await page.getByRole("heading", { level: 1, name: "Что за место?" }).waitFor();
  await page.screenshot({ path: out("stage5-step1-375.png"), fullPage: true });
});
