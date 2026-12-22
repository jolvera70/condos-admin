// UI-PERSONAL OP-3 (ui-op-cond.md): Pagos del operativo con la API simulada. Reloj 22 dic 2026 en CDMX.
import { expect, test, type Page } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";
import { A, NOW, T, capture, noInternals, pickBoard, staffApi } from "../fixtures/staff";

async function open(page: Page, over: ApiMap = {}) {
  await fixClock(page, NOW);
  await login(page, "OPERATIVO");
  const a = staffApi("OPERATIVO", over);
  const res = await mockApi(page, a.map);
  await page.goto("/pagos");
  await expect(page.getByTestId("op-payment-unit")).toBeVisible();
  return { ...a, ...res };
}

test("OP-3 (1, 2, 3, 6): vencidos y parciales con su saldo, monto = suma de saldos y POST con los dos cargos", async ({ page }, info) => {
  const a = await open(page);
  await page.getByTestId("op-payment-unit").selectOption("un1");
  await expect(page.getByTestId("op-payment-charges")).toBeVisible();
  // la petición de cargos ya no lleva status=PENDING
  // OC-REV-01: una petición por estado abierto (el servidor acepta un solo status)
  const qs = a.calls.filter((c) => c.path === "/billing/charges").map((c) => new URLSearchParams(c.query));
  expect(qs.map((q) => q.get("status")).sort()).toEqual(["OVERDUE", "PARTIALLY_PAID", "PENDING"]);
  for (const q of qs) expect(q.get("unitId")).toBe("un1");
  // vencido primero, luego el parcial y el pendiente; nada pagado ni cancelado
  const ids = await page.locator("[data-testid^='op-payment-charge-'][role='checkbox']").evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
  expect(ids).toEqual(["op-payment-charge-ch1", "op-payment-charge-ch2", "op-payment-charge-ch3"]);
  await expect(page.getByTestId("op-payment-charge-balance-ch2")).toHaveText("$1,000.00");
  await expect(page.getByTestId("op-payment-charge-ch2")).toContainText("Pagado $500.00 de $1,500.00");
  await expect(page.getByTestId("op-payment-charge-status-ch1")).toContainText("Vencido");
  await expect(page.getByTestId("op-payment-balance")).toContainText("$3,400.00");
  await page.getByTestId("op-payment-charge-ch1").click();
  await page.getByTestId("op-payment-charge-ch2").click();
  await expect(page.getByTestId("op-payment-amount")).toHaveValue("2200.00");
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "op-pagos", info.project.name);
  // 7: casillas de 44 px y una columna en móvil
  const box = await page.getByTestId("op-payment-charge-ch1").boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  if (info.project.name === "mobile") {
    const [f, p] = await Promise.all([page.getByTestId("op-payment-form").boundingBox(), page.getByTestId("op-payments-pending").boundingBox()]);
    expect(p!.y).toBeGreaterThan(f!.y + f!.height - 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
  await page.getByTestId("op-payment-submit").click();
  await expect(page.getByTestId("toast")).toContainText("Pago registrado. La administración lo confirmará.");
  const post = a.calls.find((c) => c.method === "POST")!;
  expect(post.path).toBe(`/billing/boards/${T}/payments`);
  expect(post.body).toEqual({ unitId: "un1", chargeIds: ["ch1", "ch2"], amount: 2200, method: "CASH" });
  // pendientes: unidad por nombre y desconocida sin id
  await expect(page.getByTestId("op-payment-pending-p1")).toContainText("Casa 2");
  await expect(page.getByTestId("op-payment-pending-p2")).toContainText("Unidad no encontrada");
});

test("OP-3 (5): el recordatorio no llama a la API sin confirmar; error visible", async ({ page }) => {
  let fail = true;
  const hits: string[] = [];
  await open(page, { "POST /billing/units/*/payment-reminder": (route) => {
    hits.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: fail ? 500 : 200, json: {} });
  } });
  await page.getByTestId("op-payment-unit").selectOption("un1");
  await page.getByTestId("op-payment-reminder").click();
  await expect(page.getByTestId("op-payment-reminder-dialog")).toContainText("¿Enviar recordatorio a Casa 1?");
  expect(hits).toHaveLength(0);
  await page.getByTestId("op-payment-reminder-confirm").click();
  await expect(page.getByTestId("op-payment-reminder-dialog")).toContainText("No pudimos enviar el recordatorio. Inténtalo más tarde.");
  fail = false;
  await page.getByTestId("op-payment-reminder-confirm").click();
  await expect(page.getByTestId("toast")).toContainText("Recordatorio enviado");
  expect(hits).toHaveLength(2);
  expect(hits[0]).toMatch(/\/billing\/units\/un1\/payment-reminder$/);
});

test("OP-3 (4): 403 al subir → solo el Toast de S9-07; en un condominio sin tareas el botón está deshabilitado", async ({ page }) => {
  await open(page, { "POST /files": { status: 403, body: {} } });
  await page.getByTestId("op-payment-unit").selectOption("un1");
  await page.getByTestId("op-payment-charge-ch1").click();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByTestId("payment-receipt-pick").click()]);
  await chooser.setFiles({ name: "recibo.png", mimeType: "image/png", buffer: d.PNG_1PX });
  await expect(page.getByTestId("toast")).toContainText("Solo puedes subir archivos a condominios donde tienes tareas asignadas.");
  await expect(page.getByTestId("payment-receipt-pick-error")).toHaveCount(0);
  // Arboledas: sin tareas del operativo
  await pickBoard(page, A);
  await expect(page.getByTestId("op-files-scope-banner")).toContainText("En Arboledas no tienes tareas asignadas");
});

test("OP-3: error de cargos con Reintentar y unidad sin cargos", async ({ page }) => {
  let fail = true;
  await open(page, { "GET /billing/charges": (route) => route.fulfill(fail ? { status: 500, json: {} } : { json: { content: [] } }) });
  await page.getByTestId("op-payment-unit").selectOption("un1");
  await expect(page.getByTestId("op-payment-charges-error")).toContainText("No pudimos cargar los cargos de Casa 1.");
  fail = false;
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByTestId("op-payment-no-charges")).toContainText("Casa 1 no tiene cargos pendientes.");
  await expect(page.getByTestId("op-payment-balance")).toContainText("Al corriente");
});

test("OC-REV-01: una unidad con más de 100 cargos pagados sigue mostrando sus saldos abiertos recientes", async ({ page }) => {
  // 150 cargos pagados viejos + 2 abiertos recientes; el servidor simulado pagina a `size` y filtra por `status`
  const paid = Array.from({ length: 150 }, (_, i) => ({
    id: `old${i}`, unitId: "un1", concept: `Cuota vieja ${i}`, amount: "100.00", paidAmount: "100.00",
    dueDate: new Date(Date.UTC(2014, 0, 10 + i * 30)).toISOString(), status: "PAID",
  }));
  const open2 = [
    { id: "new1", unitId: "un1", concept: "Cuota noviembre 2026", amount: "1200.00", paidAmount: "0.00", dueDate: "2026-11-10T06:00:00Z", status: "OVERDUE" },
    { id: "new2", unitId: "un1", concept: "Cuota diciembre 2026", amount: "1200.00", paidAmount: "0.00", dueDate: "2026-12-10T06:00:00Z", status: "PENDING" },
  ];
  const all = [...paid, ...open2];
  await open(page, { "GET /billing/charges": (route) => {
    const q = new URL(route.request().url()).searchParams;
    const size = Number(q.get("size") ?? 50);
    const asc = (q.get("dir") ?? "DESC") === "ASC";
    const rows = all.filter((c) => !q.get("status") || c.status === q.get("status"))
      .sort((x, y) => (asc ? 1 : -1) * x.dueDate.localeCompare(y.dueDate)).slice(0, size);
    return route.fulfill({ json: { content: rows, totalElements: rows.length } });
  } });
  await page.getByTestId("op-payment-unit").selectOption("un1");
  await expect(page.getByTestId("op-payment-charges")).toBeVisible();
  const ids = await page.locator("[data-testid^='op-payment-charge-'][role='checkbox']").evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
  expect(ids).toEqual(["op-payment-charge-new1", "op-payment-charge-new2"]);
  await expect(page.getByTestId("op-payment-balance")).toContainText("$2,400.00");
});
