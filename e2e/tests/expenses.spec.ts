// UI-PERSONAL V-3 (ui-op-cond.md): Egresos del operativo y del administrador con la API simulada.
import { expect, test, type Page } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";
import { A, NOW, T, adminQs, capture, noInternals, pickBoard, staffApi } from "../fixtures/staff";

async function open(page: Page, role: d.Role, url: string, over: ApiMap = {}, clock = NOW) {
  await fixClock(page, clock);
  await login(page, role);
  const a = staffApi(role, over);
  const res = await mockApi(page, a.map);
  await page.goto(url);
  return { ...a, ...res };
}
const expenseGets = (calls: { method: string; path: string; query: string }[], board = T) =>
  calls.filter((c) => c.method === "GET" && c.path === `/billing/boards/${board}/expenses`);

test("V-3 (1, 5): 31 dic 19:30 CDMX → diciembre 2026 y fecha 2026-12-31; sin categoría no se envía", async ({ page }) => {
  const a = await open(page, "OPERATIVO", "/egresos", {}, "2027-01-01T01:30:00Z");
  await expect(page.getByTestId("expenses-table")).toBeVisible();
  expect(expenseGets(a.calls)[0].query).toContain("period=2026-12");
  await expect(page.getByTestId("expenses-period")).toHaveValue("2026-12");
  await page.getByTestId("expense-create").click();
  await expect(page.getByTestId("expense-form-date")).toHaveValue("2026-12-31");
  await page.getByTestId("expense-form-concept").fill("Jardinería");
  await page.getByTestId("expense-form-amount").fill("1500");
  await page.getByTestId("expense-form-submit").click();
  await expect(page.getByTestId("expense-form")).toContainText("Elige una categoría.");
  expect(a.calls.filter((c) => c.method === "POST")).toHaveLength(0);
  await page.getByTestId("expense-form-category").selectOption("PAYROLL");
  await page.getByTestId("expense-form-date").fill("2026-11-28");
  await page.getByTestId("expense-form-submit").click();
  await expect(page.getByTestId("toast")).toContainText("Egreso registrado");
  const post = a.calls.find((c) => c.method === "POST")!;
  expect(post.body).toEqual({ concept: "Jardinería", category: "PAYROLL", amount: 1500, method: "TRANSFER", expenseDate: "2026-11-28" });
  // la fecha cae en noviembre: el filtro cambia a ese mes para que se vea
  await expect(page.getByTestId("expenses-period")).toHaveValue("2026-11");
});

const AGUA = { id: "eA", concept: "Agua", category: "SERVICES", amount: "100", method: "CASH", expenseDate: "2026-12-03",
  receiptFileId: `orgs/${d.ORG}/expense-receipt/a.pdf`, receiptFileName: "agua.pdf", status: "ACTIVE" };

test("V-3 (2, 4, 6, 7): operativo — traducido, sin Cancelar, cambio de mes con una petición y archivos con candado sin tareas", async ({ page }, info) => {
  const a = await open(page, "OPERATIVO", "/egresos", { [`GET /billing/boards/${A}/expenses`]: { body: { content: [AGUA] } } });
  const table = page.getByTestId("expenses-table");
  await expect(table).toContainText("Mantenimiento de elevador");
  if (info.project.name === "desktop") {
    await expect(table).toContainText("Mantenimiento");
    await expect(table).toContainText("Transferencia");
    await expect(page.getByTestId("expense-file-e1")).toContainText("factura-elevador.pdf");
  } else {
    await expect(table).toContainText("Mantenimiento · 5 dic 2026");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
  // el operativo no ve cancelados ni Cancelar
  await expect(table).not.toContainText("Pintura del acceso");
  await expect(page.getByTestId("expense-cancel-e1")).toHaveCount(0);
  await expect(page.getByTestId("expenses-tab-cancelled")).toHaveCount(0);
  expect(expenseGets(a.calls)[0].query).toContain("includeCancelled=false");
  await expect(page.getByTestId("expenses-kpi-total")).toContainText("$6,800.00");
  await expect(page.getByTestId("expenses-kpi-top")).toContainText("Mantenimiento");
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "op-egresos", info.project.name);
  const before = expenseGets(a.calls).length;
  await page.getByTestId("expenses-period").selectOption("2026-11");
  await expect.poll(() => expenseGets(a.calls).length).toBe(before + 1);
  expect(expenseGets(a.calls).at(-1)!.query).toContain("period=2026-11");
  // búsqueda local sin acentos
  await page.getByTestId("expenses-period").selectOption("2026-12");
  await page.getByTestId("expenses-search").fill("ELEVADOR");
  await expect(table).not.toContainText("Recibo de luz");
  await page.getByTestId("expenses-search").fill("zzz");
  await expect(page.getByTestId("expenses-empty-filter")).toContainText("Nada coincide con “zzz”.");
  await page.getByRole("button", { name: "Limpiar búsqueda" }).last().click();
  // Arboledas: sin tareas → banner, candado y botón deshabilitado
  await pickBoard(page, A);
  await expect(page.getByTestId("op-files-scope-banner")).toContainText("En Arboledas no tienes tareas asignadas");
  if (info.project.name === "desktop") await expect(page.getByTestId("expense-file-eA")).toHaveAttribute("aria-label", "agua.pdf (sin acceso)");
  await page.getByTestId("expense-create").click();
  await expect(page.getByTestId("expense-receipt-pick")).toBeDisabled();
  await expect(page.getByTestId("expense-form")).toContainText("Solo puedes subir archivos a condominios donde tienes tareas asignadas.");
});

test("V-3 (3): administrador — Cancelar pide confirmación, pasa a Cancelados sin recargar y el KPI baja", async ({ page }, info) => {
  const a = await open(page, "ADMINISTRADOR", `/board-expenses?${adminQs()}`);
  await expect(page.getByTestId("admin-expenses")).toContainText("Condominios");
  await expect(page.getByTestId("expenses-tab-cancelled")).toContainText("Cancelados (1)");
  expect(expenseGets(a.calls)[0].query).toContain("includeCancelled=true");
  await assertDodVisual(page);
  await capture(page, "admin-board-expenses", info.project.name);
  const gets = expenseGets(a.calls).length;
  if (info.project.name === "desktop") await page.getByTestId("expense-cancel-e2").click();
  else { await page.getByTestId("expenses-table-row-e2").click(); await page.getByTestId("expense-cancel-e2").click(); }
  await expect(page.getByTestId("expense-cancel-dialog")).toContainText("¿Cancelar el egreso “Recibo de luz”?");
  await expect(page.getByTestId("expense-cancel-dialog")).toContainText("$2,300.00 del 12 dic 2026. Dejará de contar en los totales y en Reportes.");
  expect(a.calls.filter((c) => c.method === "PATCH")).toHaveLength(0);
  await page.getByTestId("expense-cancel-confirm").click();
  await expect(page.getByTestId("toast")).toContainText("Egreso cancelado");
  expect(a.calls.filter((c) => c.method === "PATCH").map((c) => c.path)).toEqual(["/billing/expenses/e2/cancel"]);
  await expect(page.getByTestId("expenses-tab-cancelled")).toContainText("Cancelados (2)");
  await expect(page.getByTestId("expenses-kpi-total")).toContainText("$4,500.00");
  expect(expenseGets(a.calls).length).toBe(gets);
  await page.getByTestId("expenses-tab-cancelled").click();
  await expect(page.getByTestId("expenses-table")).toContainText("Recibo de luz");
  await noInternals(page);
});

test("V-3 / OC-10: supervisor con condominio ajeno → admin-board-forbidden sin Reintentar; sin boardId → admin-no-board", async ({ page }) => {
  await open(page, "SUPERVISOR", `/board-expenses?${adminQs(A, "Arboledas")}`, { [`GET /billing/boards/${A}/expenses`]: { status: 403, body: {} } });
  await expect(page.getByTestId("admin-board-forbidden")).toContainText("No tienes acceso a este condominio.");
  await expect(page.getByRole("button", { name: "Reintentar" })).toHaveCount(0);
  await page.goto("/board-expenses");
  await expect(page.getByTestId("admin-no-board")).toContainText("Elige un condominio");
  await page.getByRole("button", { name: "Ir a Condominios" }).click();
  await expect(page).toHaveURL(/\/boards/);
});
