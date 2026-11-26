import { expect, test } from "@playwright/test";

test.describe("витрина компонентов", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/dev/ui");
    await expect(page.getByRole("heading", { name: "Витрина компонентов" })).toBeVisible();
  });

  test("обе темы отрисованы разными цветами фона", async ({ page }) => {
    const [light, dark] = await Promise.all(
      ["light", "dark"].map((t) => page.locator(`[data-theme="${t}"]`).last().evaluate((el) => getComputedStyle(el).backgroundColor)),
    );
    expect(light).toBe("rgb(250, 250, 249)");
    expect(dark).toBe("rgb(15, 17, 21)");
  });

  test("модальное окно держит фокус и закрывается по Esc", async ({ page }) => {
    const open = page.getByRole("button", { name: "Открыть окно" }).first();
    await open.click();
    const dialog = page.getByRole("dialog", { name: "Новый проект" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Название")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
  });

  test("числовое поле принимает запятую и проверяет пределы", async ({ page }) => {
    const field = page.getByLabel("Длина").first();
    await field.fill("12,5");
    await field.press("Enter");
    await expect(field).toHaveValue("12,5");
    await field.fill("500");
    await field.press("Tab");
    await expect(page.getByText("Не больше 100 м").first()).toBeVisible();
  });

  test("уведомление об ошибке остаётся до закрытия", async ({ page }) => {
    await page.getByRole("button", { name: "Ошибка" }).first().click();
    const alert = page.getByRole("alert").filter({ hasText: "Не удалось сохранить" });
    await expect(alert).toBeVisible();
    await alert.getByRole("button", { name: "Закрыть уведомление" }).click();
    await expect(alert).toBeHidden();
  });
});
