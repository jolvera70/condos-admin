// S9-05 (sprint-9-diseno-reportes.md §9): Reportes con la API simulada (forma real del backend).
// Reloj 18 dic 2026 10:42 CDMX. Torres del Sol 96 000/120 000 (80 %), Arboledas 22 500/45 000 (50 %), egresos 38 500 y
// 12 000, categorías SERVICES 30 000 y PAYROLL 20 500, trabajo con 1 vencida y 2 terminadas.
// Capturas "después" con CAPTURE_DIR=<carpeta>.
import { expect, test, type Page, type Route } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";
type Role = d.Role;

const T = d.BOARD; // Torres del Sol
const A = d.BOARD2; // Arboledas

const collectionDec = [
  { boardId: T, billed: "120000.00", collected: "96000.00", percentage: 80 },
  { boardId: A, billed: "45000.00", collected: "22500.00", percentage: 50 },
];
const collectionFor = (period: string | null) =>
  period === "2026-12" ? collectionDec : [
    { boardId: T, billed: "120000.00", collected: "110000.00", percentage: 91.7 },
    { boardId: A, billed: "45000.00", collected: "40000.00", percentage: 88.9 },
  ];
const work = {
  open: 2, inProgress: 1, overdue: 1, doneInPeriod: 2, avgCloseDays: 3.24,
  perDayDone: Array.from({ length: 18 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, "0")}`, done: i === 0 || i === 13 ? 1 : 0 })),
  byBoard: [
    { boardId: A, boardName: "Arboledas", open: 0, inProgress: 0, overdue: 0, doneInPeriod: 1 },
    { boardId: T, boardName: "Torres del Sol", open: 2, inProgress: 1, overdue: 1, doneInPeriod: 1 },
  ],
  // campos @Deprecated que el servidor todavía manda: la pantalla no los usa
  openTasks: 2, overdueTasks: 1, statusPie: [{ label: "Abiertas", value: 2 }], overdueByColony: [{ label: "Torres del Sol", value: 66 }],
};

function api(over: ApiMap = {}, role: Role = "ADMINISTRADOR") {
  const periods: string[] = [];
  const queries: Record<string, string[]> = { reports: [], categories: [] };
  const map: ApiMap = {
    "/auth/me": { body: d.me(role, "Ana Ruiz") },
    "/board/boards": { body: { content: d.boards } },
    "GET /billing/stats/collection-by-board": (route: Route) => {
      const p = new URL(route.request().url()).searchParams.get("period");
      periods.push(p ?? "");
      return route.fulfill({ json: collectionFor(p) });
    },
    "GET /billing/stats/expenses-by-board": { body: [{ boardId: T, totalExpenses: "38500.00" }, { boardId: A, totalExpenses: "12000.00" }] },
    "GET /billing/stats/expenses-by-category": (route: Route) => {
      queries.categories.push(new URL(route.request().url()).search);
      return route.fulfill({ json: [{ category: "PAYROLL", total: "20500.00" }, { category: "SERVICES", total: "30000.00" }] });
    },
    "GET /board/reports": (route: Route) => {
      queries.reports.push(new URL(route.request().url()).search);
      return route.fulfill({ json: work });
    },
    "GET /board/reports/export/csv": (route: Route) => route.fulfill({ status: 200, contentType: "text/csv", body: "\uFEFFPeriodo,1 al 18 de diciembre de 2026\n" }),
    "GET /board/boards/*/work-report": { body: {} },
    ...over,
  };
  return { map, periods, queries };
}

async function open(page: Page, map: ApiMap, url = "/reports", role: Role = "ADMINISTRADOR") {
  await fixClock(page, "2026-12-18T16:42:00Z");
  await login(page, role);
  const res = await mockApi(page, map);
  await page.goto(url);
  return res;
}

async function noInternals(page: Page) {
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/\b[0-9a-f]{24}\b/);
  expect(text).not.toMatch(/\b(OPEN|IN_PROGRESS|DONE|CANCELED|SERVICES|PAYROLL|OTHER)\b/);
  expect(text).not.toMatch(/\d{4}-\d{2}(?!\d)/);
  expect(text).not.toMatch(/T\d\d:/);
  expect(text).not.toMatch(/colonia/i);
  expect(text).not.toMatch(/\bboard\b/i);
  expect(text).not.toMatch(/orgId/);
  expect(text.replace(/[\u00A9\u00AE\u2122]/g, "")).not.toMatch(/\p{Extended_Pictographic}/u);
}

const count = (log: { path: string }[], path: string) => log.filter((r) => r.path === path).length;

async function capture(page: Page, name: string, project: string) {
  const dir = process.env.CAPTURE_DIR;
  if (!dir) return;
  await page.screenshot({ path: `${dir}/despues-${name}-${project === "mobile" ? "movil" : "desktop"}.png`, fullPage: true });
}

test("S9-05 (1, 2, 3, 12): Cobranza por defecto con KPIs, gráfica de peor a mejor, sin internos; DoD visual en las 3 pestañas", async ({ page }, info) => {
  const a = api();
  const res = await open(page, a.map);
  await expect(page.getByTestId("reports-kpi-billed")).toContainText("$165,000");
  await expect(page.getByTestId("reports-period")).toHaveValue("2026-12");
  await expect(page.getByTestId("reports-period").locator("option:checked")).toHaveText("Diciembre 2026");
  await expect(page.getByTestId("reports-tab-collection")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("reports-kpi-collected")).toContainText("$118,500");
  await expect(page.getByTestId("reports-kpi-pending")).toContainText("$46,500");
  await expect(page.getByTestId("reports-kpi-rate")).toContainText("71.8 %");
  await expect(page.getByTestId("reports-kpi-rate-tone")).toContainText("Regular");

  const chart = page.getByTestId("reports-chart-collection");
  await expect(chart).toHaveAttribute("role", "img");
  const label = (await chart.getAttribute("aria-label")) ?? "";
  expect(label).toContain("Arboledas 50.0 %");
  expect(label).toContain("Torres del Sol 80.0 %");
  const items = chart.getByTestId("reports-chart-collection-item");
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText("Arboledas");
  await expect(items.nth(0)).toContainText("50.0 %");
  await expect(items.nth(0)).toContainText("Baja");
  await expect(items.nth(1)).toContainText("Torres del Sol");
  await expect(items.nth(1)).toContainText("Regular");
  await expect(page.getByTestId("reports-chart-collection-trend")).toBeVisible();
  // 1 petición del periodo + 5 meses anteriores de la tendencia
  expect(a.periods.filter((p) => p === "2026-12")).toHaveLength(1);
  expect(a.periods).toHaveLength(6);
  expect(count(res.log, "/board/reports")).toBe(0); // Trabajo no se pide hasta abrir la pestaña
  await expect(page.getByText(/Atraso por colonia|Estado actual|Tendencia de tareas|Colonias activas|Listo|Actualizando/)).toHaveCount(0);

  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "reportes-cobranza", info.project.name);
  await capture(page, "reportes", info.project.name);

  // Layout (12)
  if (info.project.name === "desktop") {
    const hx = (await page.getByTestId("reports-header").boundingBox())!.x;
    for (const t of ["Cobranza por condominio", "Cobrado por mes", "Detalle por condominio"]) {
      const box = await page.getByText(t, { exact: true }).first().boundingBox();
      expect(box!.x, t).toBeGreaterThanOrEqual(hx);
    }
  } else {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const b1 = (await page.getByTestId("reports-kpi-billed").boundingBox())!;
    const b2 = (await page.getByTestId("reports-kpi-collected").boundingBox())!;
    const b3 = (await page.getByTestId("reports-kpi-pending").boundingBox())!;
    expect(Math.abs(b1.y - b2.y)).toBeLessThan(2); // 2×2
    expect(b3.y).toBeGreaterThan(b1.y + 20);
    const p = (await page.getByTestId("reports-period").boundingBox())!;
    const bd = (await page.getByTestId("reports-board").boundingBox())!;
    expect(bd.y).toBeGreaterThan(p.y); // apilados
    expect(p.width).toBeGreaterThan(300);
  }

  await page.getByTestId("reports-tab-expenses").click();
  await expect(page.getByTestId("reports-chart-categories")).toBeVisible();
  await noInternals(page);
  await assertDodVisual(page);
  if (info.project.name === "mobile") expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await capture(page, "reportes-gastos", info.project.name);

  await page.getByTestId("reports-tab-work").click();
  await expect(page.getByTestId("reports-kpi-overdue")).toContainText("1");
  await noInternals(page);
  await assertDodVisual(page);
  if (info.project.name === "mobile") expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await capture(page, "reportes-trabajo", info.project.name);
});

test("S9-05 (4): cambiar el periodo hace 1 petición por fuente, va en la URL y se conserva al recargar", async ({ page }) => {
  const a = api();
  const res = await open(page, a.map, "/reports?tab=work");
  await expect(page.getByTestId("reports-kpi-open")).toContainText("2");
  const before = { reports: count(res.log, "/board/reports") };
  a.periods.length = 0;
  await page.getByTestId("reports-period").selectOption("2026-11");
  await expect(page).toHaveURL(/period=2026-11/);
  await expect.poll(() => count(res.log, "/board/reports")).toBe(before.reports + 1);
  const q = res.log.filter((r) => r.path === "/board/reports");
  expect(q).toHaveLength(2);
  await expect.poll(() => a.periods.filter((p) => p === "2026-11").length).toBe(1);
  expect(a.queries.reports.at(-1)).toContain("from=2026-11-01&to=2026-11-30");
  expect(a.queries.reports[0]).toContain("from=2026-12-01&to=2026-12-18");
  await page.reload();
  await expect(page.getByTestId("reports-period")).toHaveValue("2026-11");
  await expect(page.getByTestId("reports-tab-work")).toHaveAttribute("aria-selected", "true");
});

test("S9-05 (5, 8): 'Necesitan atención' lleva a Arboledas; con un condominio elegido todo se recalcula sin pedir de nuevo", async ({ page }) => {
  const a = api();
  const res = await open(page, a.map);
  const row = page.getByTestId(`reports-attention-${A}`);
  await expect(row).toContainText("Arboledas");
  await expect(row).toContainText("Cobranza de 50.0 %");
  await expect(page.getByTestId(`reports-attention-${T}`)).toHaveCount(0);
  const before = res.log.length;
  await row.click();
  await expect(page).toHaveURL(new RegExp(`boardId=${A}`));
  await expect(page.getByTestId("reports-board")).toHaveValue(A);
  await expect(page.getByTestId("reports-kpi-billed")).toContainText("$45,000");
  await expect(page.getByTestId("reports-kpi-collected")).toContainText("$22,500");
  await expect(page.getByTestId("reports-kpi-pending")).toContainText("$22,500");
  await expect(page.getByTestId("reports-kpi-rate")).toContainText("50.0 %");
  await expect(page.getByTestId("reports-table-collection").getByTestId(/reports-table-collection-row-/)).toHaveCount(1);
  await expect(page.getByTestId("reports-attention")).toHaveCount(0);
  expect(res.log.slice(before).filter((r) => r.path.startsWith("/billing/") || r.path === "/board/boards")).toEqual([]);

  await page.getByTestId("reports-tab-expenses").click();
  await expect(page.getByTestId("reports-kpi-expenses")).toContainText("$12,000");
  const cats = res.log.filter((r) => r.path === "/billing/stats/expenses-by-category");
  expect(cats).toHaveLength(1);
  expect(a.queries.categories[0]).toContain(`boardId=${A}`);

  // "Todos" otra vez: vuelve la card y no se repite cobranza
  await page.getByTestId("reports-board").selectOption("");
  await expect(page.getByTestId("reports-attention")).toBeVisible();
});

test("S9-05 (6): Gastos con cobrado menos egresos, categorías traducidas y saldo negativo en tono error", async ({ page }) => {
  const a = api();
  await open(page, a.map, "/reports?tab=expenses");
  await expect(page.getByTestId("reports-kpi-expenses")).toContainText("$50,500");
  await expect(page.getByTestId("reports-kpi-collected-2")).toContainText("$118,500");
  const bal = page.getByTestId("reports-kpi-balance");
  await expect(bal).toContainText("$68,000");
  await expect(bal).toContainText("Alcanzó para los gastos");
  const cats = page.getByTestId("reports-chart-categories-item");
  await expect(cats.nth(0)).toContainText("Servicios");
  await expect(cats.nth(1)).toContainText("Nómina");
  await expect(page.getByTestId(`reports-table-expenses-row-${T}`)).toBeVisible();

  // Egresos mayores que lo cobrado
  const b = api({ "GET /billing/stats/expenses-by-board": { body: [{ boardId: T, totalExpenses: "150000.00" }] } });
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockApi(page, b.map);
  await page.reload();
  const neg = page.getByTestId("reports-kpi-balance");
  await expect(neg).toContainText("−$31,500");
  await expect(neg).toContainText("Faltaron $31,500");
  await expect(page.getByTestId(`reports-attention-${T}`)).toContainText("Gastó más de lo que cobró");
});

test("S11-06 (1): 'Reporte financiero' por condominio en Gastos y Cobranza con el mes del filtro", async ({ page }) => {
  const a = api({ "GET /board/boards/*/financial-report": { status: 500 } });
  await open(page, a.map, "/reports?tab=expenses&period=2026-11");
  const btn = page.getByTestId(`reports-finance-report-${T}`);
  await expect(btn).toHaveAccessibleName("Reporte financiero de Torres del Sol");
  await assertDodVisual(page);
  await btn.click();
  await expect(page).toHaveURL(/board-finance-report/);
  let url = new URL(page.url());
  expect(url.searchParams.get("period")).toBe("2026-11");
  expect(url.searchParams.get("boardId")).toBe(T);
  expect(url.searchParams.get("boardName")).toBe("Torres del Sol");
  await expect(page.getByTestId("fin-period")).toHaveValue("2026-11");
  await page.goto("/reports?tab=collection&period=2026-12");
  await page.getByTestId(`reports-finance-report-${A}`).click();
  await expect(page).toHaveURL(/board-finance-report/);
  url = new URL(page.url());
  expect(url.searchParams.get("period")).toBe("2026-12");
  expect(url.searchParams.get("boardId")).toBe(A);
});

test("S9-05 (7): Trabajo con vencidas en error y 'Reporte de trabajo' con el mes completo", async ({ page }) => {
  const a = api();
  await open(page, a.map, "/reports?tab=work");
  await expect(page.getByTestId("reports-kpi-overdue")).toContainText("1");
  await expect(page.getByTestId("reports-kpi-open")).toContainText("1 en curso");
  await expect(page.getByTestId("reports-kpi-done")).toContainText("2");
  await expect(page.getByTestId("reports-kpi-avg")).toContainText("3.2 días");
  await expect(page.getByTestId("reports-work-caption")).toContainText("terminadas en diciembre 2026");
  const weeks = page.getByTestId("reports-chart-done-weekly");
  expect(await weeks.getAttribute("aria-label")).toContain("1–6 dic 1");
  // la tabla empieza por el de más vencidas
  await expect(page.getByTestId("reports-table-work").getByTestId(/reports-table-work-row-/).first()).toContainText("Torres del Sol");
  const btn = page.getByTestId(`reports-work-report-${T}`);
  await expect(btn).toHaveAccessibleName("Reporte de trabajo de Torres del Sol");
  await btn.click();
  await expect(page).toHaveURL(/board-report/);
  const url = new URL(page.url());
  expect(url.searchParams.get("from")).toBe("2026-12-01");
  expect(url.searchParams.get("to")).toBe("2026-12-31");
  expect(url.searchParams.get("boardName")).toBe("Torres del Sol");
});

test("S9-05 (9): CSV de Cobranza en el cliente; Trabajo con token; 500 → Toast", async ({ page }) => {
  const a = api({
    "GET /board/reports/export/csv": (route: Route) => {
      expect(route.request().headers()["authorization"]).toMatch(/^Bearer /);
      return route.fulfill({ status: 200, contentType: "text/csv", body: "x" });
    },
  });
  const res = await open(page, a.map);
  await expect(page.getByTestId("reports-kpi-billed")).toContainText("$165,000");
  // Esperar a que terminen las peticiones de la tendencia antes de contar (antes era intermitente en móvil).
  await expect(page.getByTestId("reports-chart-collection-trend")).toBeVisible();
  await page.waitForLoadState("networkidle");
  const before = res.log.length;
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("reports-csv").click()]);
  expect(dl.suggestedFilename()).toBe("cobranza-2026-12.csv");
  const text = (await (await dl.createReadStream()).toArray()).map((b) => b.toString("utf8")).join("");
  expect(text.charCodeAt(0)).toBe(0xfeff);
  expect(text.slice(1).split(/\r?\n/)[0]).toBe("Condominio,Facturado,Cobrado,Pendiente,Cobranza (%)");
  expect(text).not.toMatch(/[0-9a-f]{24}/);
  expect(res.log.length).toBe(before);

  await page.getByTestId("reports-tab-work").click();
  await expect(page.getByTestId("reports-kpi-open")).toBeVisible();
  const [dl2] = await Promise.all([page.waitForEvent("download"), page.getByTestId("reports-csv").click()]);
  expect(dl2.suggestedFilename()).toBe("trabajo-2026-12.csv");
  expect(count(res.log, "/board/reports/export/csv")).toBe(1);

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockApi(page, api({ "GET /board/reports/export/csv": { status: 500, body: {} } }).map);
  await page.getByTestId("reports-csv").click();
  await expect(page.getByTestId("toast")).toContainText("No pudimos descargar el archivo.");
});

test("S9-05 (10): D-6 por bloque — error con Reintentar de una sola fuente, vacío, carga y 403", async ({ page }) => {
  const a = api({ "GET /billing/stats/collection-by-board": { status: 500, body: { message: "boom" } } });
  const res = await open(page, a.map);
  await expect(page.getByTestId("reports-error-collection")).toContainText("No pudimos cargar la cobranza.");
  const n = { col: count(res.log, "/billing/stats/collection-by-board"), exp: count(res.log, "/billing/stats/expenses-by-board"), boards: count(res.log, "/board/boards") };
  await page.getByTestId("reports-error-collection").getByRole("button", { name: "Reintentar" }).click();
  await expect.poll(() => count(res.log, "/billing/stats/collection-by-board")).toBe(n.col + 1);
  await page.waitForTimeout(300);
  expect(count(res.log, "/billing/stats/collection-by-board")).toBe(n.col + 1);
  expect(count(res.log, "/billing/stats/expenses-by-board")).toBe(n.exp);
  expect(count(res.log, "/board/boards")).toBe(n.boards);
});

test("S9-05 (10): vacío, carga lenta y 403", async ({ page }) => {
  await open(page, api({ "GET /billing/stats/collection-by-board": { body: [] } }).map);
  await expect(page.getByTestId("reports-empty-collection")).toContainText("Sin cuotas en diciembre 2026");
  await assertDodVisual(page);

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockApi(page, api({ "GET /billing/stats/collection-by-board": { body: collectionDec, delayMs: 2000 } }).map);
  await page.reload();
  await expect(page.getByTestId("reports-loading-collection")).toBeVisible();
  await expect(page.getByTestId("reports-kpi-billed")).toContainText("$165,000");

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockApi(page, api({ "GET /board/reports": { status: 403, body: {} } }).map);
  await page.goto("/reports?tab=work");
  const err = page.getByTestId("reports-error-work");
  await expect(err).toContainText("No tienes acceso a estos reportes.");
  await expect(err.getByRole("button", { name: "Reintentar" })).toHaveCount(0);
});

test("S9-05 (11): SUPERVISOR ve sus condominios con el subtítulo propio y sin selector de organización", async ({ page }) => {
  const a = api({ "/board/boards": { body: { content: [d.boards[1]] } },
    "GET /billing/stats/collection-by-board": { body: [collectionDec[1]] } }, "SUPERVISOR");
  await open(page, a.map, "/reports", "SUPERVISOR");
  await expect(page.getByText("Cobranza, gastos y trabajo de los condominios que supervisas.")).toBeVisible();
  await expect(page.getByTestId("reports-kpi-billed")).toContainText("$45,000");
  await expect(page.getByText(/Organización|orgId/)).toHaveCount(0);
  await noInternals(page);
});
