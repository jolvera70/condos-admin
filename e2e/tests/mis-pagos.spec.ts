// S3-06: estado de cuenta claro y en español (+ S3-05 en pantalla).
import { expect, test } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, condominoApi, fixClock, login, mockApi } from "../fixtures/harness";

test.beforeEach(async ({ page }) => { await fixClock(page); await login(page, "CONDOMINO"); });

test("QA-S3-06a/e/f: enums traducidos (incl. estado desconocido), parcial, saldo y DoD visual", async ({ page }) => {
  await mockApi(page, condominoApi());
  await page.goto("/mis-pagos");
  await expect(page.getByTestId("statement-balance")).toHaveText(/\$2,700\.00/);
  await expect(page.getByText("Pagaste $150.00 de $300.00")).toBeVisible();
  await expect(page.getByRole("progressbar").first()).toBeVisible();
  const text = await page.locator("body").innerText();
  for (const es of ["Vencido", "Pendiente", "Pagado", "Cancelado"]) expect(text).toContain(es);
  await assertDodVisual(page);
  // Pestaña de pagos: métodos y conciliación en español.
  await page.getByRole("tab", { name: /^Pagos \(/ }).click();
  const pays = await page.locator("body").innerText();
  for (const es of ["Transferencia", "Efectivo", "Tarjeta", "Depósito", "Confirmado", "En revisión", "Rechazado"]) expect(pays).toContain(es);
  await assertDodVisual(page);
  await expect(page).toHaveScreenshot("mis-pagos.png", { fullPage: true });
});

test("QA-S3-06c: error → ErrorState con Reintentar que vuelve a pedir", async ({ page }) => {
  let calls = 0;
  await mockApi(page, condominoApi({
    "/billing/account-statement": async (route) => { calls++; await route.fulfill({ status: 500, json: {} }); },
  }));
  await page.goto("/mis-pagos");
  const retry = page.getByRole("button", { name: /Reintentar/ });
  await expect(retry.first()).toBeVisible();
  const before = calls;
  await retry.first().click();
  await expect.poll(() => calls).toBeGreaterThan(before);
});

test("QA-S3-06c: sin cargos → EmptyState", async ({ page }) => {
  await mockApi(page, condominoApi({ "/billing/account-statement": { body: d.statement(d.summaryUpToDate, [], []) } }));
  await page.goto("/mis-pagos");
  await expect(page.getByText(/Aún no tienes cargos/)).toBeVisible();
});

test("QA-S3-06g: el CSV se pide con Authorization y sin token en la URL", async ({ page }) => {
  const seen: { url: string; auth?: string }[] = [];
  await mockApi(page, condominoApi({
    "/billing/account-statement/export/csv": async (route) => {
      seen.push({ url: route.request().url(), auth: route.request().headers()["authorization"] });
      await route.fulfill({ status: 200, contentType: "text/csv", body: "concepto,monto\n" });
    },
  }));
  await page.goto("/mis-pagos");
  await page.getByTestId("statement-csv").click();
  await expect.poll(() => seen.length).toBeGreaterThan(0);
  expect(seen[0].auth).toMatch(/^Bearer /);
  expect(seen[0].url).not.toMatch(/token=|jwt=|access_token=/i);
});

test("S6-02 (ARQ-40): pago rechazado → 'Rechazado' + 'Motivo: …' en texto plano, sin datos del staff, DoD visual", async ({ page }) => {
  const rejected = { ...d.payments[2], rejectionReason: "El monto no coincide <b>con</b> la transferencia" };
  await mockApi(page, condominoApi({
    "/billing/account-statement": { body: d.statement(d.summary, d.charges, [d.payments[0], rejected]) },
  }));
  await page.goto("/mis-pagos");
  await page.getByRole("tab", { name: /^Pagos \(/ }).click();
  const reason = page.getByTestId("payment-rejection-reason");
  await expect(reason).toHaveCount(1);
  await expect(reason).toHaveText("Motivo: El monto no coincide <b>con</b> la transferencia");
  expect(await reason.locator("b").count()).toBe(0); // no se interpreta como HTML
  await expect(page.getByText("Rechazado")).toBeVisible();
  await assertDodVisual(page);
});
