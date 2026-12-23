// UI-CONDOMINO CO-4 y CO-5 (ui-op-cond.md): Finanzas del condominio, menú del comité y redirección de Actas y
// Aprobaciones. API simulada, reloj 22 dic 2026 21:00 CDMX.
import { expect, test } from "@playwright/test";
import { assertDodVisual } from "../fixtures/harness";
import { B1, B2, openCondo, pickUnit } from "../fixtures/condo";
import { capture, noInternals } from "../fixtures/staff";

const collection = (calls: { method: string; path: string; query: string }[]) =>
  calls.filter((c) => c.method === "GET" && c.path === "/billing/stats/collection-by-board/mine");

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

test("CO-4 (2–4): 73 % y montos del mes en curso; otro mes pide su periodo; sin Próximamente", async ({ page }, info) => {
  const a = await openCondo(page);
  await page.goto("/finanzas");
  await expect(page.getByTestId("co-finance-percent")).toHaveText("73 %");
  await expect(page.getByTestId("co-finance-amounts")).toHaveText("Se han cobrado $7,300.00 de $10,000.00 en cuotas.");
  await expect(page.getByTestId("co-finance-collection")).toContainText("Cobranza de diciembre 2026");
  await expect(page.getByTestId("co-finance")).toContainText("Unidad Torre A-302");
  const first = collection(a.calls)[0];
  expect(first.query).toContain(`boardId=${B1}`);
  expect(first.query).toContain("period=2026-12");
  await expect(page.locator("body")).not.toContainText(/Fondo de reserva|Gasto del mes|Próximamente/);
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "cond-finanzas", info.project.name);
  await page.getByTestId("co-finance-period").selectOption("2026-11");
  await expect.poll(() => collection(a.calls).at(-1)?.query ?? "").toContain("period=2026-11");
  await expect(page.getByTestId("co-finance-collection")).toContainText("Cobranza de noviembre 2026");
  await page.getByTestId("co-finance-my-payments").click();
  await expect(page).toHaveURL(/mis-pagos/);
});

test("CO-4 (1): cambiar la unidad en el shell vuelve a pedir con el condominio nuevo", async ({ page }) => {
  const a = await openCondo(page);
  await page.goto("/finanzas");
  await expect(page.getByTestId("co-finance-percent")).toBeVisible();
  await pickUnit(page, "Casa 7");
  await expect.poll(() => collection(a.calls).at(-1)?.query ?? "").toContain(`boardId=${B2}`);
  await expect(page.getByTestId("co-finance")).toContainText("Unidad Casa 7");
});

test("CO-4 (5): un 500 muestra el error con Reintentar; sin cuotas → vacío; 403 propio", async ({ page }) => {
  let status = 500;
  let body: unknown = {};
  await openCondo(page, { "GET /billing/stats/collection-by-board/mine": (route) => route.fulfill({ status, json: body }) });
  await page.goto("/finanzas");
  await expect(page.getByTestId("co-finance-error")).toContainText("No pudimos cargar la cobranza.");
  status = 200; body = { boardId: B1, billed: 0, collected: 0, percentage: 0 };
  await page.getByTestId("co-finance-error").getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByTestId("co-finance-empty")).toContainText("Aún no hay cuotas de diciembre 2026.");
  status = 403;
  await page.getByTestId("co-finance-period").selectOption("2026-10");
  await expect(page.getByTestId("co-finance-error")).toContainText("No tienes acceso a esta información.");
  await expect(page.getByTestId("co-finance-error").getByRole("button", { name: "Reintentar" })).toHaveCount(0);
});

test("sin unidad asignada → co-no-unit", async ({ page }) => {
  await openCondo(page, { "/board/units/mine": { body: [] } });
  await page.goto("/finanzas");
  await expect(page.getByTestId("co-no-unit")).toContainText("Todavía no tienes una unidad asignada");
});
