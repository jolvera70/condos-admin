// S5-02 (S3-08, ARQ-30): panel general del administrador con la API simulada. Criterios visuales 1, 2 (parte del
// panel), 3 y 5 de S3-08, D-6 (carga/error/vacío) y el inicio del operativo migrado al tema.
import { expect, test, type Page } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";

function panelApi(over: ApiMap = {}): ApiMap {
  return {
    "/auth/me": { body: d.me("ADMINISTRADOR") },
    "/board/boards": { body: { content: d.boards } },
    "/billing/stats/summary": { body: d.billingSummary() },
    "/board/payment-info/recent-changes": { body: [] },
    ...over,
  };
}

async function openPanel(page: Page, over: ApiMap = {}) {
  await fixClock(page);
  await login(page, "ADMINISTRADOR");
  const api = await mockApi(page, panelApi(over));
  await page.goto("/");
  await expect(page.getByTestId("company-home")).toBeVisible();
  return api;
}

test("S5-02 (visual 1): KPIs en una fila a 1366 px y en dos a 1024 px; morosidad 18.4 → borde de error", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "criterio de escritorio");
  await openPanel(page);
  const ids = ["kpi-collected", "kpi-outstanding", "kpi-delinquency", "kpi-pending-reconciliation"];
  await expect(page.getByTestId("kpi-collected")).toContainText("$86,400");
  await expect(page.getByTestId("boards-table")).toBeVisible(); // layout estable (sin skeletons)
  const ys = async () => Promise.all(ids.map(async (id, i) => Math.round((await page.getByTestId(id).boundingBox())?.y ?? -1000 * (i + 1))));
  await expect.poll(async () => { const r = await ys(); return Math.max(...r) - Math.min(...r); }, { message: "misma fila a 1366" })
    .toBeLessThanOrEqual(1);

  const k = page.getByTestId("kpi-delinquency");
  await expect(k).toContainText("18.4 %");
  await expect(k).toContainText("Arriba de 15 %");
  expect(await k.evaluate((el) => getComputedStyle(el).borderLeftColor)).toBe("rgb(180, 35, 24)");
  await expect(page.getByTestId("kpi-collected")).toContainText("▲ 8 % vs. noviembre");

  await page.setViewportSize({ width: 1024, height: 820 });
  await expect.poll(async () => {
    const t = await ys();
    return Math.abs(t[0] - t[1]) <= 1 && Math.abs(t[2] - t[3]) <= 1 && t[2] - t[0] > 40;
  }, { message: "dos filas de dos a 1024" }).toBe(true);
});

test("S5-02 (visual 1): morosidad 10 → sin borde de error", async ({ page }) => {
  await openPanel(page, { "/billing/stats/summary": { body: d.billingSummary({ delinquencyRate: 10 }) } });
  const k = page.getByTestId("kpi-delinquency");
  await expect(k).toContainText("10.0 %");
  await expect(k).not.toContainText("Arriba de 15 %");
  expect(await k.evaluate((el) => getComputedStyle(el).borderLeftColor)).not.toBe("rgb(180, 35, 24)");
});

test("S5-02 (visual 3 y 5): tabla de condominios sin encabezados en mayúsculas, unida por boardId, DoD visual", async ({ page }, info) => {
  await openPanel(page);
  const table = page.getByTestId("boards-table");
  await expect(table).toBeVisible();
  await expect(table).toContainText("Torres del Sol");
  await expect(table).toContainText("Arboledas");
  if (info.project.name === "desktop") {
    for (const key of ["name", "units", "collection", "delinquent", "supervisor"]) {
      const h = page.getByTestId(`boards-table-header-${key}`);
      expect(await h.evaluate((el) => getComputedStyle(el).textTransform)).not.toBe("uppercase");
      expect((await h.innerText()).trim()).not.toMatch(/^[A-ZÁÉÍÓÚÑ ]+$/);
    }
    await expect(table).toContainText("Ana López");
    await expect(table).toContainText("Sin asignar");
  } else {
    await expect(table).toContainText("40 unidades · 8 con adeudo");
  }
  await expect(page.getByTestId("today-pending")).toContainText("Pagos por conciliar");
  await assertDodVisual(page);
});

test("S5-03 (visual 2): 'Pagos por conciliar' lleva a la cobranza del condominio con pagos por revisar", async ({ page }) => {
  await openPanel(page, {
    "GET /billing/boards/*/schedules": { body: [] },
    "GET /board/boards/*/units": { body: d.units },
    "GET /billing/charges": { body: { content: [], totalElements: 0 } },
    "GET /billing/payments": { body: { content: [], totalElements: 0 } },
  });
  await page.getByTestId("kpi-pending-reconciliation").click();
  await expect(page).toHaveURL(new RegExp(`board-billing.*boardId=${d.BOARD}.*tab=reconciliation`));
  await expect(page.getByTestId("billing-tab-reconciliation")).toHaveAttribute("aria-selected", "true");
});

test("S5-02 (D-6): sin pendientes → 'Todo al día'; sin condominios → EmptyState; error del resumen → ErrorState y el resto se ve", async ({ page }) => {
  await openPanel(page, {
    "/billing/stats/summary": { body: d.billingSummary({ pendingReconciliation: { count: 0, amount: "0.00" } }) },
    "/board/boards": { body: { content: [] } },
  });
  await expect(page.getByTestId("today-pending-empty")).toContainText("Todo al día. No hay pendientes para hoy.");
  await expect(page.getByTestId("boards-empty")).toContainText("Aún no tienes condominios");

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockApi(page, panelApi({ "/billing/stats/summary": { status: 500, body: { message: "boom" } } }));
  await page.reload();
  await expect(page.getByTestId("kpi-error")).toContainText("No pudimos cargar la cobranza.");
  await expect(page.getByTestId("boards-table")).toContainText("Torres del Sol");
  await expect(page.locator("body")).not.toContainText("boom");
});

test("S5-02 (D-6): KPIs en carga muestran skeleton", async ({ page }) => {
  await openPanel(page, { "/billing/stats/summary": { body: d.billingSummary(), delayMs: 4000 } });
  await expect(page.getByTestId("kpi-collected")).not.toContainText("$");
  await expect(page.getByTestId("kpi-collected")).toContainText("$86,400", { timeout: 10_000 });
});

test("S5-02: el resumen se pide con el periodo y el selector cambia de mes", async ({ page }) => {
  const api = await openPanel(page);
  await expect(page.getByTestId("period-label")).toHaveText("Diciembre 2026");
  await expect(page.getByTestId("period-next")).toHaveCount(0);
  await page.getByTestId("period-prev").click();
  await expect(page.getByTestId("period-label")).toHaveText("Noviembre 2026");
  await expect.poll(() => api.log.filter((l) => l.path === "/billing/stats/summary").length).toBeGreaterThanOrEqual(2);
});

test("S5-02: inicio del operativo con el tema (sin emojis, sin enums, axe AA)", async ({ page }) => {
  await fixClock(page);
  await login(page, "OPERATIVO");
  await mockApi(page, {
    "/auth/me": { body: d.me("OPERATIVO") },
    "/board/boards": { body: { content: d.boards } },
    "/board/tasks": { body: { content: [{ id: "t1", boardId: d.BOARD, title: "Fuga en la cisterna", status: "OPEN", createdAt: "2026-12-15T20:00:00Z" }] } },
    "/billing/charges": { body: { content: [], totalElements: 4 } },
    "/billing/stats/collection-by-board/mine": { body: { boardId: d.BOARD, billed: "100", collected: "80", percentage: 80 } },
  });
  await page.goto("/");
  await expect(page.getByTestId("operator-home")).toBeVisible();
  await expect(page.getByTestId("operator-tasks")).toContainText("Fuga en la cisterna");
  await expect(page.getByTestId("operator-kpi-collection")).toContainText("80 %");
  await assertDodVisual(page);
});

test("S6-01 (ARQ-39): el SUPERVISOR solo ve en la tabla los condominios que tiene asignados", async ({ page }) => {
  await fixClock(page);
  await login(page, "SUPERVISOR");
  await mockApi(page, panelApi({
    "/auth/me": { body: d.me("SUPERVISOR") },
    "/board/boards": { body: { content: [{ ...d.boards[0], supervisorUserId: "u-supervisor" }, { ...d.boards[1], supervisorUserId: "u-otro" }] } },
    // El backend ya limita el resumen a sus boards (S6-01); el front no muestra filas ajenas aunque llegaran.
    "/billing/stats/summary": { body: d.billingSummary({ byBoard: [d.billingSummary().byBoard[0]] }) },
  }));
  await page.goto("/");
  await expect(page.getByTestId("company-home")).toBeVisible();
  const table = page.getByTestId("boards-table");
  await expect(table).toContainText("Torres del Sol");
  await expect(table).not.toContainText("Arboledas");
  await assertDodVisual(page);
});
