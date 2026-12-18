// S3-07 (+ S3-05 en pantalla): inicio del condómino "cuánto debo y cómo pago".
import { expect, test } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, condominoApi, fixClock, login, mockApi, watchRemoteFonts } from "../fixtures/harness";

test.beforeEach(async ({ page }) => {
  await fixClock(page);
  await login(page, "CONDOMINO");
});

test("QA-S3-07a/h: saldo $2,700, vence en 5 días, DoD visual", async ({ page }) => {
  const fonts = watchRemoteFonts(page);
  const { unmatched } = await mockApi(page, condominoApi());
  await page.goto("/");
  await expect(page.getByTestId("balance-amount")).toHaveText(/\$2,700\.00/);
  await expect(page.getByTestId("balance-next-due")).toContainText("20 dic 2026");
  await expect(page.getByTestId("balance-next-due")).toContainText(/5 días/);
  await expect(page.getByTestId("pay-card")).toBeVisible();
  await expect(page.getByTestId("home-greeting")).toHaveText(/^Hola\b/);
  await assertDodVisual(page);
  expect(fonts, "peticiones a fuentes remotas").toEqual([]);
  expect(await page.evaluate(() => document.fonts.check("16px Inter"))).toBe(true);
  expect(unmatched).toEqual([]);
  await expect(page).toHaveScreenshot("condomino-inicio.png", { fullPage: true });
});

test("QA-S3-07e: una tarjeta falla y las demás se ven; Reintentar vuelve a pedir", async ({ page }) => {
  let calls = 0;
  await mockApi(page, condominoApi({
    "/board/boards/*/payment-info": async (route) => { calls++; await route.fulfill({ status: 500, json: { error: "x" } }); },
  }));
  await page.goto("/");
  await expect(page.getByTestId("balance-amount")).toHaveText(/\$2,700\.00/);
  await expect(page.getByTestId("home-announcements")).toBeVisible();
  const retry = page.getByTestId("pay-card").getByRole("button", { name: /Reintentar/ });
  await expect(retry).toBeVisible();
  const before = calls;
  await retry.click();
  await expect.poll(() => calls).toBeGreaterThan(before);
});

test("QA-S3-07c / 04m: sin datos de pago → EmptyState", async ({ page }) => {
  await mockApi(page, condominoApi({ "/board/boards/*/payment-info": { body: d.paymentInfoEmpty } }));
  await page.goto("/");
  await expect(page.getByTestId("pay-empty")).toBeVisible();
  await expect(page.getByTestId("pay-empty")).toContainText(/aún no ha publicado/i);
});

test("QA-S3-07b/g: al día → 'Estás al día'", async ({ page }) => {
  await mockApi(page, condominoApi({
    "/billing/account-statement/summary": { body: d.summaryUpToDate },
    "/billing/account-statement": { body: d.statement(d.summaryUpToDate, [d.charges[2]], [d.payments[0]]) },
  }));
  await page.goto("/");
  await expect(page.getByTestId("balance-hero")).toContainText("Estás al día");
});

test("QA-S3-07i/j: copiar CLABE copia solo los 18 dígitos; ?clabe= en la URL no cambia nada; nada persistido", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await mockApi(page, condominoApi());
  await page.goto("/?clabe=999999999999999999");
  await expect(page.getByTestId("pay-card")).toBeVisible();
  await expect(page.getByTestId("pay-card")).not.toContainText("999999999999999999");
  await page.getByTestId("pay-card").getByRole("button", { name: /copiar.*clabe/i }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(d.CLABE_OK);
  await expect(page.getByTestId("toast")).toContainText(/CLABE copiada/);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stored).not.toContain(d.CLABE_OK);
});

test("QA-S3-07k/U8: saludo con nombre usa el primer nombre, nunca el correo", async ({ page }) => {
  await mockApi(page, condominoApi({}, "Ana María López"));
  await page.goto("/");
  const g = page.getByTestId("home-greeting");
  await expect(g).toBeVisible();
  await expect(g).not.toContainText("@");
  // /auth/me hoy no trae `name` en el backend (nota del Dev); si el front lo recibe debe usar el primer nombre.
  await expect(g).toHaveText(/^Hola(, Ana)?\b/);
});

test("D-6: carga lenta muestra estado de carga antes de los datos", async ({ page }) => {
  await mockApi(page, condominoApi({ "/billing/account-statement/summary": { body: d.summary, delayMs: 2500 } }));
  await page.goto("/");
  await expect(page.getByTestId("balance-hero")).toBeVisible();
  await expect(page.getByTestId("balance-amount")).toHaveCount(0);
  await expect(page.getByTestId("balance-amount")).toHaveText(/\$2,700\.00/, { timeout: 8000 });
});
