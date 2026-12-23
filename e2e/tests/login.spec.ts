// S3-03 / S3-12: login profesional, mensajes genéricos, sin doble envío.
import { expect, test } from "@playwright/test";
import { assertDodVisual, mockApi, watchRemoteFonts } from "../fixtures/harness";
import { capture } from "../fixtures/staff";

const GENERIC = /El correo o la contraseña no coinciden/;

async function fill(page: import("@playwright/test").Page) {
  await page.getByTestId("login-email").fill("persona@example.test");
  await page.getByTestId("login-password").fill("x".repeat(12));
}

test("QA-S3-03f/c / S12-02: sin Google/Regístrate; «¿Olvidaste tu contraseña?» y «Aviso de privacidad»; foco inicial en correo; DoD visual", async ({ page }, info) => {
  const fonts = watchRemoteFonts(page);
  await mockApi(page, {});
  await page.goto("/login");
  await expect(page.getByTestId("login-email")).toBeFocused();
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/Google|Regístrate|Se te olvidó|Términos de uso/i);
  await expect(page.getByTestId("login-forgot")).toHaveText("¿Olvidaste tu contraseña?");
  await expect(page.getByTestId("login-privacy-link")).toBeVisible();
  await assertDodVisual(page);
  expect(fonts).toEqual([]);
  await expect(page).toHaveScreenshot("login.png", { fullPage: true });
  await capture(page, "login", info.project.name); // S12-06 (S12-REV-08b): captura «después» del login
});

for (const status of [401, 403, 404]) {
  test(`QA-S3-03e: ${status} → mismo mensaje genérico, sin e.message del backend`, async ({ page }) => {
    await mockApi(page, { "POST /auth/login": { status, body: { message: `detalle-interno-${status}` } } });
    await page.goto("/login");
    await fill(page);
    await page.getByTestId("login-submit").click();
    await expect(page.getByTestId("login-error")).toHaveText(GENERIC);
    expect(await page.locator("body").innerText()).not.toContain("detalle-interno");
  });
}

test("QA-S3-03e: 500 y red caída → 'No pudimos conectar' y el botón se recupera", async ({ page }) => {
  await mockApi(page, { "POST /auth/login": { status: 500 } });
  await page.goto("/login");
  await fill(page);
  await page.getByTestId("login-submit").click();
  await expect(page.getByTestId("login-error")).toContainText(/No pudimos conectar/);
  await expect(page.getByTestId("login-submit")).toBeEnabled();
});

test("QA-S3-03e: red caída (abort)", async ({ page }) => {
  await mockApi(page, { "POST /auth/login": { abort: true } });
  await page.goto("/login");
  await fill(page);
  await page.getByTestId("login-submit").click();
  await expect(page.getByTestId("login-error")).toContainText(/No pudimos conectar/);
});

test("S3-12: 429 → aviso de espera", async ({ page }) => {
  await mockApi(page, { "POST /auth/login": { status: 429 } });
  await page.goto("/login");
  await fill(page);
  await page.getByTestId("login-submit").click();
  await expect(page.getByTestId("login-error")).toContainText("Demasiados intentos. Espera un minuto e inténtalo de nuevo."); // D10 literal
});

test("QA-S3-03e: doble clic + Enter → 1 sola petición; QA-S3-03g: la contraseña no queda en storage ni consola", async ({ page }) => {
  const consoleText: string[] = [];
  page.on("console", (m) => consoleText.push(m.text()));
  const { log } = await mockApi(page, { "POST /auth/login": { status: 401, delayMs: 1500 } });
  await page.goto("/login");
  await fill(page);
  await page.getByTestId("login-submit").dblclick();
  await page.getByTestId("login-password").press("Enter");
  await expect(page.getByTestId("login-error")).toBeVisible({ timeout: 8000 });
  expect(log.filter((l) => l.method === "POST" && l.path === "/auth/login").length).toBe(1);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stored + consoleText.join("\n")).not.toContain("x".repeat(12));
});
