import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { MAIL_DIR } from "../../playwright.config";

const PASSWORD = "надёжный-пароль-1";

function uniqueEmail(tag: string): string {
  return `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

async function registerViaUi(page: Page, email: string, name = "Анна Тестова") {
  await page.goto("/register");
  await page.getByLabel("Имя").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  // Новый пользователь сразу попадает в опрос (PRD FR-06).
  await expect(page).toHaveURL("/onboarding");
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Кабинет" })).toBeVisible();
}

/** Последнее письмо для адреса из папки, куда API браузерных тестов сохраняет почту. */
function lastMailTo(email: string): { to: string; subject: string; text: string } {
  const files = readdirSync(MAIL_DIR).filter((f) => f.endsWith(".json")).sort();
  for (const f of files.reverse()) {
    const mail = JSON.parse(readFileSync(join(MAIL_DIR, f), "utf8"));
    if (mail.to === email) return mail;
  }
  throw new Error(`Нет письма для ${email}`);
}

test("регистрация → кабинет → выход → вход", async ({ page }) => {
  const email = uniqueEmail("reg");
  await registerViaUi(page, email);
  await expect(page.getByRole("heading", { name: "Кабинет" })).toBeVisible();
  await expect(page.getByText(email).first()).toBeVisible();

  await page.getByRole("button", { name: /Анна Тестова/ }).click();
  await page.getByRole("menuitem", { name: "Выйти" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "Войти" })).toBeVisible();

  await page.goto("/account");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount/);
  await page.getByLabel("Email").fill(email.toUpperCase());
  await page.getByLabel("Пароль", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page).toHaveURL("/account");
});

test("ошибки входа показываются словами", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page.getByText("Введите email")).toBeVisible();
  await expect(page.getByText("Введите пароль")).toBeVisible();

  await page.getByLabel("Email").fill(uniqueEmail("nobody"));
  await page.getByLabel("Пароль", { exact: true }).fill("неверный-пароль");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Неверный email или пароль." })).toBeVisible();
});

test("регистрация с занятым email предлагает войти", async ({ page, browser }) => {
  const email = uniqueEmail("dup");
  await registerViaUi(page, email);
  const guest = await browser.newPage();
  await guest.goto("/register");
  await guest.getByLabel("Имя").fill("Другой");
  await guest.getByLabel("Email").fill(email);
  await guest.getByLabel("Пароль", { exact: true }).fill(PASSWORD);
  await guest.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(guest.getByText("Email уже используется")).toBeVisible();
  await expect(guest.getByRole("link", { name: "Войти с этим email" })).toBeVisible();
  await guest.close();
});

test("сброс пароля по ссылке из письма", async ({ page }) => {
  const email = uniqueEmail("reset");
  await registerViaUi(page, email);
  await page.context().clearCookies();

  await page.goto("/login");
  await page.getByRole("link", { name: "Забыли пароль?" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Отправить ссылку" }).click();
  await expect(page.getByRole("heading", { name: "Проверьте почту" })).toBeVisible();

  let link = "";
  await expect(async () => {
    const mail = lastMailTo(email);
    link = mail.text.match(/https?:\/\/\S+\/reset\?token=[\w-]+/)?.[0] ?? "";
    expect(link).not.toBe("");
  }).toPass({ timeout: 5000 });
  await page.goto(new URL(link).pathname + new URL(link).search);
  await page.getByLabel("Новый пароль", { exact: true }).fill("совсем-новый-2");
  await page.getByLabel("Повторите пароль").fill("совсем-новый-2");
  await page.getByRole("button", { name: "Сохранить пароль" }).click();
  await expect(page).toHaveURL("/login?reset=1");
  await expect(page.getByText("Пароль изменён. Войдите с новым паролем.")).toBeVisible();

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill("совсем-новый-2");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page).toHaveURL("/onboarding");

  // Ссылка одноразовая.
  await page.context().clearCookies();
  await page.goto(new URL(link).pathname + new URL(link).search);
  await page.getByLabel("Новый пароль", { exact: true }).fill("третий-пароль-3");
  await page.getByLabel("Повторите пароль").fill("третий-пароль-3");
  await page.getByRole("button", { name: "Сохранить пароль" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Ссылка недействительна" })).toBeVisible();
});

test("профиль: имя и часовой пояс сохраняются", async ({ page }) => {
  await registerViaUi(page, uniqueEmail("profile"));
  await page.getByLabel("Имя").fill("Мария");
  await page.getByLabel("Часовой пояс").selectOption("Europe/Moscow");
  await page.getByRole("button", { name: "Сохранить" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Профиль сохранён" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Имя")).toHaveValue("Мария");
  await expect(page.getByLabel("Часовой пояс")).toHaveValue("Europe/Moscow");
  await expect(page.getByRole("button", { name: /Мария/ })).toBeVisible();
});

test("смена пароля и удаление аккаунта", async ({ page }) => {
  const email = uniqueEmail("delete");
  await registerViaUi(page, email);
  await page.getByRole("tab", { name: "Настройки" }).click();
  await page.getByLabel("Текущий пароль").fill("неверный");
  await page.getByLabel("Новый пароль", { exact: true }).fill("другой-пароль-9");
  await page.getByLabel("Повторите новый пароль").fill("другой-пароль-9");
  await page.getByRole("button", { name: "Сменить пароль" }).click();
  await expect(page.getByText("Неверный пароль")).toBeVisible();
  await page.getByLabel("Текущий пароль").fill(PASSWORD);
  await page.getByRole("button", { name: "Сменить пароль" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Пароль изменён" })).toBeVisible();

  await page.getByRole("button", { name: "Удалить аккаунт" }).click();
  const dialog = page.getByRole("dialog", { name: "Удалить аккаунт?" });
  await expect(dialog.getByRole("button", { name: "Удалить навсегда" })).toBeDisabled();
  await dialog.getByLabel("Введите пароль для подтверждения").fill("другой-пароль-9");
  await dialog.getByRole("button", { name: "Удалить навсегда" }).click();
  await expect(page).toHaveURL("/?deleted=1");
  await expect(page.getByRole("status").filter({ hasText: "Аккаунт удалён" })).toBeVisible();

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill("другой-пароль-9");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Неверный email или пароль." })).toBeVisible();
});

test("кнопка Google без ключей недоступна и объясняет почему", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Войти через Google" })).toBeDisabled();
  await expect(page.getByText("Вход через Google пока не настроен")).toBeVisible();
  await page.goto("/login?error=google_email_unverified");
  await expect(page.getByRole("alert")).toContainText("Почта в аккаунте Google не подтверждена");
});

test("вошедший пользователь не видит страницу входа", async ({ page }) => {
  await registerViaUi(page, uniqueEmail("guest"));
  await page.goto("/login");
  await expect(page).toHaveURL("/onboarding");
});
