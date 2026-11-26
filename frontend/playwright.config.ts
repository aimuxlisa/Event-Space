import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

/**
 * Браузерные проверки на установленных Chrome и Edge (TESTING §2), без скачивания браузеров.
 * Поднимают собственные API (порт 8001, база eventspace_e2e, очищается) и сайт (порт 5174),
 * чтобы не трогать базу и серверы разработки.
 */
export const E2E_URL = "http://localhost:5174";
export const MAIL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "e2e-mail");
const HERE = dirname(fileURLToPath(import.meta.url));
// Прямые слеши: Playwright разбирает команду сам, обратные слеши в ней теряются.
const PYTHON = resolve(HERE, "../backend/.venv/Scripts/python.exe").replaceAll("\\", "/");
const E2E_API = resolve(HERE, "../backend/e2e_server.py").replaceAll("\\", "/");

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  fullyParallel: true,
  workers: 2,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: E2E_URL,
    locale: "ru-RU",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chrome", use: { ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1920, height: 1080 } } },
    { name: "edge", use: { ...devices["Desktop Edge"], channel: "msedge", viewport: { width: 1920, height: 1080 } } },
  ],
  webServer: [
    {
      command: `"${PYTHON}" -X utf8 "${E2E_API}"`,
      url: "http://127.0.0.1:8001/api/health",
      reuseExistingServer: false,
      timeout: 60_000,
      env: { APP_URL: E2E_URL, MAIL_OUTBOX_DIR: MAIL_DIR, PYTHONUTF8: "1" },
    },
    {
      command: "npx vite --port 5174 --strictPort",
      url: E2E_URL,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { API_TARGET: "http://127.0.0.1:8001" },
    },
  ],
});
