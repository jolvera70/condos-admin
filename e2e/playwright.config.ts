// e2e/playwright.config.ts — arnés QA (Sprint 3 §0). Sirve `dist/` (expo export -p web) con API simulada.
// Local:  npx expo export -p web && PW_CHANNEL=chrome npx playwright test -c e2e
// CI:     contenedor mcr.microsoft.com/playwright (Chromium incluido); los snapshots de referencia se generan ahí.
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 8091);
const channel = process.env.PW_CHANNEL || undefined; // "chrome" usa el Chrome del sistema (sin descargar navegadores)

export default defineConfig({
  testDir: "./tests",
  timeout: 45_000,
  expect: { timeout: 10_000, toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: "disabled" } },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never", outputFolder: "../e2e-report" }]] : "list",
  outputDir: "../e2e-results",
  // Los snapshots solo se comparan si E2E_SNAPSHOTS=1 (se activan cuando Diseño apruebe la línea base del CI).
  ignoreSnapshots: process.env.E2E_SNAPSHOTS !== "1",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel,
    locale: "es-MX",
    timezoneId: "America/Mexico_City",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 820 }, channel } },
    { name: "mobile", use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: false, hasTouch: true, channel } },
  ],
  webServer: {
    command: `node e2e/serve.mjs dist ${PORT}`,
    cwd: "..",
    url: `http://127.0.0.1:${PORT}/login`,
    reuseExistingServer: !process.env.CI,
  },
});
