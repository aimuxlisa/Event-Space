import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "@playwright/test";

/** Снимки экранов для отчёта по этапу: SCREENS=1 npx playwright test screens --project=chrome */
test.skip(!process.env.SCREENS, "снимки делаются только по запросу (SCREENS=1)");

const here = dirname(fileURLToPath(import.meta.url));
const out = (name: string) => resolve(here, "../../../docs/screens", name);

test("снимки страниц входа и кабинета", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/login");
  await page.getByRole("heading", { name: "Вход" }).waitFor();
  await page.screenshot({ path: out("stage3-login-1366.png") });

  await page.goto("/register");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await page.getByText("Введите имя").waitFor();
  await page.screenshot({ path: out("stage3-register-errors-1366.png") });

  await page.getByLabel("Имя").fill("Анна Петрова");
  await page.getByLabel("Email").fill(`screens-${Date.now()}@example.com`);
  await page.getByLabel("Пароль", { exact: true }).fill("надёжный-пароль-1");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await page.getByRole("heading", { name: "Кабинет" }).waitFor();
  await page.screenshot({ path: out("stage3-account-profile-1366.png") });
  await page.getByRole("tab", { name: "Настройки" }).click();
  await page.screenshot({ path: out("stage3-account-settings-1366.png"), fullPage: true });

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/account");
  await page.getByRole("heading", { name: "Кабинет" }).waitFor();
  await page.screenshot({ path: out("stage3-account-375.png"), fullPage: true });
});
