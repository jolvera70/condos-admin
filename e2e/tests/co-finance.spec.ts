// UI-CONDOMINO CO-4 y CO-5 (ui-op-cond.md) + S11-06: Finanzas del condominio (versión para residentes del reporte
// financiero), menú del comité y redirección de Actas y Aprobaciones. API simulada, reloj 22 dic 2026 21:00 CDMX.
import { expect, test, type Route } from "@playwright/test";
import { FIN_INTERNALS, emptyReport, financeReport, residentsReport } from "../fixtures/finance";
import { assertDodVisual } from "../fixtures/harness";
import { B1, B2, openCondo, pickUnit } from "../fixtures/condo";
import { capture, noInternals } from "../fixtures/staff";

test("CO-5 (1–3): el menú del comité tiene 6 ítems; /actas y /aprobaciones llevan al Inicio", async ({ page }, info) => {
  await openCondo(page);
  await page.goto("/");
  await expect(page.getByTestId("balance-hero")).toBeVisible();
  if (info.project.name === "mobile") await page.getByTestId("topbar-menu").click();
  const nav = page.locator('[data-testid^="nav-item-"]:visible');
  await expect(nav).toHaveCount(6);
  await expect(page.getByTestId("nav-item-actas")).toHaveCount(0);
  await expect(page.getByTestId("nav-item-aprobaciones")).toHaveCount(0);
  await expect(page.getByText("Comité de vigilancia").first()).toBeVisible(); // el rol se sigue mostrando
  for (const path of ["/actas", "/aprobaciones"]) {
    await page.goto(path);
    await expect(page.getByTestId("balance-hero")).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("body")).not.toContainText("Próximamente");
  }
});

type Q = { path: string; query: string; auth?: string };
/** financial-report del condómino: registra la petición y responde con `body` (o lo que diga `reply`). */
function finance(log: Q[], reply: (route: Route) => Promise<void> | void = (route) => route.fulfill({ json: residentsReport({ cutoffDate: "2026-12-22" }) })) {
  return {
    "GET /board/boards/*/financial-report": (route: Route) => {
      const u = new URL(route.request().url());
      log.push({ path: u.pathname.replace(/^.*\/condos\/api/, ""), query: u.search });
      return reply(route);
    },
    "GET /board/boards/*/financial-report/pdf": (route: Route) => {
      const u = new URL(route.request().url());
      log.push({ path: u.pathname.replace(/^.*\/condos\/api/, ""), query: u.search, auth: route.request().headers()["authorization"] });
      return route.fulfill({ status: 200, contentType: "application/pdf", body: Buffer.from("%PDF-1.4\n%%EOF\n") });
    },
  };
}

test("S11-06 (8): versión para residentes del condominio de la unidad, sin detalle por unidad, proveedor ni archivos", async ({ page }, info) => {
  const log: Q[] = [];
  // Aunque una respuesta trajera detalle por unidad o proveedor, la versión para residentes no los dibuja.
  const leaky = residentsReport({ cutoffDate: "2026-12-22", delinquency: { ...(financeReport() as any).delinquency } });
  (leaky as any).expenses.items[3].providerName = "Juan Pérez";
  await openCondo(page, finance(log, (route) => route.fulfill({ json: leaky })));
  await page.goto("/finanzas");
  await expect(page.getByTestId("fin-kpi-income")).toContainText("$30,000.00");
  expect(log[0].path).toBe(`/board/boards/${B1}/financial-report`);
  expect(log[0].query).toBe("?period=2026-12&audience=residents");
  await expect(page.getByTestId("co-finance")).toContainText("Unidad Torre A-302");
  await expect(page.getByTestId("fin-in-progress")).toContainText("las cifras son al 22 de diciembre de 2026");
  for (const id of ["fin-kpi-expenses", "fin-kpi-net", "fin-kpi-cumulative", "fin-sentence", "fin-income", "fin-categories", "fin-charges", "fin-delinquency", "fin-aging", "fin-expenses"]) {
    await expect(page.getByTestId(id)).toBeVisible();
  }
  await expect(page.getByTestId("fin-delinquency-units")).toHaveText("4 de 20 (20 %)");
  await expect(page.getByTestId("fin-delinquency-table")).toHaveCount(0);
  await expect(page.getByTestId("fin-expenses-notice")).toHaveCount(0);
  await expect(page.locator('[data-testid^="fin-receipt-"]')).toHaveCount(0);
  await expect(page.locator('[data-testid^="fin-no-receipt-"]')).toHaveCount(0);
  await expect(page.getByTestId("fin-opening-missing")).toHaveCount(0);
  const body = page.locator("body");
  await expect(body).not.toContainText(/Proveedor|Juan Pérez|Casa 20|Ana López|recibo-luz\.pdf|Detalle por unidad/);
  await expect(page.getByTestId("fin-expenses")).toContainText("Sí");
  await expect(page.getByTestId("fin-expenses")).toContainText("No");
  await expect(page.getByTestId("co-finance-my-payments")).toBeVisible();
  await expect(body).not.toContainText(/fondo|Fondo de reserva|Gasto del mes|Próximamente/);
  await noInternals(page);
  expect(await body.innerText()).not.toMatch(FIN_INTERNALS);
  await assertDodVisual(page);
  await capture(page, "co-finance", info.project.name);
  const dir = process.env.CAPTURE_DIR;
  if (dir) await page.screenshot({ path: `${dir}/despues-co-finance-${info.project.name === "mobile" ? "movil" : "desktop"}.png`, fullPage: true });

  // Otro mes pide su periodo; el PDF para residentes con token.
  await page.getByTestId("co-finance-period").selectOption("2026-11");
  await expect.poll(() => log.at(-1)?.query ?? "").toBe("?period=2026-11&audience=residents");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("co-finance-pdf").click()]);
  expect(dl.suggestedFilename()).toBe("reporte-financiero-residentes-torres-del-sol-2026-11.pdf");
  const pdf = log.at(-1)!;
  expect(pdf.path).toBe(`/board/boards/${B1}/financial-report/pdf`);
  expect(pdf.query).toBe("?period=2026-11&audience=residents");
  expect(pdf.auth).toMatch(/^Bearer /);
  await page.getByTestId("co-finance-my-payments").click();
  await expect(page).toHaveURL(/mis-pagos/);
});

test("S11-06 / CO-4 (1): cambiar la unidad en el shell vuelve a pedir con el condominio nuevo", async ({ page }) => {
  const log: Q[] = [];
  await openCondo(page, finance(log));
  await page.goto("/finanzas");
  await expect(page.getByTestId("fin-kpi-income")).toBeVisible();
  await pickUnit(page, "Casa 7");
  await expect.poll(() => log.at(-1)?.path ?? "").toBe(`/board/boards/${B2}/financial-report`);
  await expect(page.getByTestId("co-finance")).toContainText("Unidad Casa 7");
});

test("S11-06 (10) / CO-4 (5): 500 con Reintentar; mes sin movimientos; 403 propio sin Reintentar", async ({ page }) => {
  let status = 500;
  let body: unknown = {};
  const log: Q[] = [];
  await openCondo(page, finance(log, (route) => route.fulfill({ status, json: body })));
  await page.goto("/finanzas");
  await expect(page.getByTestId("fin-error")).toContainText("No pudimos generar el reporte financiero.");
  status = 200; body = { ...emptyReport({ period: "2026-12" }), audience: "residents" };
  await page.getByTestId("fin-error").getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByTestId("fin-empty")).toContainText("Sin movimientos en diciembre 2026");
  await expect(page.getByTestId("co-finance-pdf")).toBeEnabled();
  status = 403;
  await page.getByTestId("co-finance-period").selectOption("2026-10");
  await expect(page.getByTestId("fin-forbidden")).toContainText("No tienes acceso a este condominio");
  await expect(page.getByTestId("fin-forbidden").getByRole("button", { name: "Reintentar" })).toHaveCount(0);
});

test("sin unidad asignada → co-no-unit", async ({ page }) => {
  await openCondo(page, { "/board/units/mine": { body: [] } });
  await page.goto("/finanzas");
  await expect(page.getByTestId("co-no-unit")).toContainText("Todavía no tienes una unidad asignada");
});
