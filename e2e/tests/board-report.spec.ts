// S8-03 (§D8.2): reporte de trabajo para el comité con la API simulada. Reloj 18 dic 2026 10:42 CDMX.
// Capturas "después" con CAPTURE_DIR=<carpeta>.
import { expect, test, type Page, type Route } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";

const KEY = (n: string) => `orgs/${d.ORG}/boards/${d.BOARD}/task-attachment/${n}`;
const REPORT_URL = `/board-report?boardId=${d.BOARD}&orgId=${d.ORG}&boardName=Torres%20del%20Sol`;

function report(over: Record<string, unknown> = {}) {
  return {
    board: { id: d.BOARD, name: "Torres del Sol" }, from: "2026-12-01", to: "2026-12-31",
    generatedAt: "2026-12-18T16:42:00Z", generatedByName: "Ana Ruiz",
    summary: { done: 1, inProgress: 1, open: 2, overdue: 1, avgCloseDays: 6.1, doneWithBeforeAfter: 1 },
    done: [{ id: "t3", title: "Cambiar luminarias del estacionamiento", description: "Seis lámparas LED.", assigneeName: "Luis Pérez",
      createdAt: "2026-12-08T15:00:00Z", completedAt: "2026-12-14T17:00:00Z", closeDays: 6.1,
      before: [{ id: "a1", key: KEY("a1.png"), contentType: "image/png" }],
      after: [{ id: "a2", key: KEY("a2.png"), contentType: "image/png" }, { id: "a4", key: KEY("a4.png"), contentType: "image/png" }], extraPhotos: 1 }],
    pending: [
      { id: "t1", title: "Reparar fuga en la cisterna", status: "OPEN", assigneeName: "Luis Pérez", dueDate: "2026-12-12", overdue: true, daysOverdue: 6 },
      { id: "t2", title: "Pintar barandal del acceso", status: "IN_PROGRESS", assigneeName: null, dueDate: "2026-12-20", overdue: false, daysOverdue: 0 },
      { id: "t4", title: "Revisar bomba de la alberca", status: "OPEN", assigneeName: null, dueDate: null, overdue: false, daysOverdue: 0 },
    ],
    truncated: false,
    ...over,
  };
}

const file = (route: Route) => route.fulfill({ status: 200, contentType: "image/png", body: d.PNG_1PX });

function api(reply: (route: Route) => Promise<void> | void, extra: ApiMap = {}) {
  const queries: string[] = [];
  const map: ApiMap = {
    "/auth/me": { body: d.me("ADMINISTRADOR", "Ana Ruiz") },
    "/user/users": { body: d.people },
    "/board/boards": { body: { content: d.boards } },
    "GET /board/boards/*/tasks": { body: { content: d.tasks } },
    "GET /board/boards/*/work-report": (route) => { queries.push(new URL(route.request().url()).search); return reply(route); },
    "GET /files/orgs/*/boards/*/task-attachment/*": file,
    ...extra,
  };
  return { map, queries };
}

async function open(page: Page, map: ApiMap, url = REPORT_URL) {
  await fixClock(page, "2026-12-18T16:42:00Z");
  await login(page, "ADMINISTRADOR");
  const res = await mockApi(page, map);
  await page.goto(url);
  return res;
}

async function noInternals(page: Page) {
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/\b(OPEN|IN_PROGRESS|DONE|CANCELED|ARCHIVED)\b/);
  expect(text).not.toMatch(/\b[0-9a-f]{24}\b/);
  expect(text).not.toMatch(/T\d\d:/);
  expect(text).not.toMatch(/\bboard\b/i);
  expect(text.replace(/[\u00A9\u00AE\u2122]/g, "")).not.toMatch(/\p{Extended_Pictographic}/u);
}

async function capture(page: Page, name: string, project: string) {
  const dir = process.env.CAPTURE_DIR;
  if (!dir) return;
  await page.screenshot({ path: `${dir}/despues-${name}-${project === "mobile" ? "movil" : "desktop"}.png`, fullPage: true });
}

test("S8-03 (1, 2, 7): desde Tareas abre el reporte de diciembre con KPIs, fotos antes/después y pendientes; DoD visual", async ({ page }, info) => {
  const a = api((r) => r.fulfill({ json: report() }), { "GET /board/*/tasks/*/attachments": { body: [] } });
  await open(page, a.map, `/board-tasks?boardId=${d.BOARD}&orgId=${d.ORG}&boardName=Torres%20del%20Sol`);
  await page.getByTestId("task-report").click();
  await expect(page.getByTestId("board-report")).toBeVisible();
  await expect(page.getByText("Torres del Sol · Para compartir con el comité")).toBeVisible();
  await expect(page.getByTestId("report-period")).toHaveValue("2026-12");
  await expect(page.getByTestId("report-kpi-done")).toContainText("1");
  await expect(page.getByTestId("report-kpi-done")).toContainText("en diciembre 2026");
  await expect(page.getByTestId("report-kpi-pending")).toContainText("1 vencida");
  await expect(page.getByTestId("report-kpi-avg")).toContainText("6.1 días");
  await expect(page.getByText("Se terminó 1 tarea; 1 con fotos del antes y del después.")).toBeVisible();
  expect(a.queries).toEqual(["?from=2026-12-01&to=2026-12-31"]);
  const row = page.getByTestId("report-task-t3");
  await expect(row).toContainText("Terminada el 14 dic 2026 · Luis Pérez · 6 días");
  await expect(row).toContainText("+1 foto en la tarea");
  await expect(page.getByTestId("report-before-t3")).toBeVisible();
  await expect(page.getByTestId("report-after-t3")).toBeVisible();
  await expect(page.getByTestId("report-pending")).toContainText("Pendientes al 18 dic 2026");
  await expect(page.getByTestId("report-pending")).toContainText("Reparar fuga en la cisterna");
  await expect(page.getByTestId("report-pending")).toContainText("Sin asignar");
  await noInternals(page);
  // sin scroll horizontal
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await assertDodVisual(page);
  await capture(page, "board-report", info.project.name);

  await page.getByTestId("report-before-t3").click();
  await expect(page.getByTestId("evidence-viewer-caption")).toContainText("Antes · Cambiar luminarias del estacionamiento");
});

test("S8-03 (2): una tarea sin foto del después muestra el recuadro 'Sin foto'", async ({ page }) => {
  const r = report();
  (r.done[0] as any).after = [];
  const a = api((route) => route.fulfill({ json: r }));
  await open(page, a.map);
  await expect(page.getByTestId("report-before-t3")).toBeVisible();
  await expect(page.getByTestId("report-after-t3")).toHaveCount(0);
  await expect(page.getByTestId("report-task-t3").getByTestId("report-no-photo")).toContainText("Sin foto");
});

test("S8-03 (3): fechas a mano con Hasta < Desde avisan y deshabilitan el PDF; cambiar de mes hace UNA petición", async ({ page }) => {
  const a = api((route) => route.fulfill({ json: report() }));
  await open(page, a.map);
  await expect(page.getByTestId("report-task-t3")).toBeVisible();
  await page.getByTestId("report-period").selectOption("2026-11");
  await expect.poll(() => a.queries.length).toBe(2);
  expect(a.queries[1]).toBe("?from=2026-11-01&to=2026-11-30");
  await page.waitForTimeout(300);
  expect(a.queries).toHaveLength(2);

  await page.getByTestId("report-period").selectOption("custom");
  await page.getByTestId("report-from").fill("2026-12-10");
  await page.getByTestId("report-to").fill("2026-12-01");
  await expect(page.getByTestId("report-period-error")).toContainText("La fecha final debe ser igual o posterior a la inicial.");
  await expect(page.getByTestId("report-pdf")).toBeDisabled();
  await page.getByTestId("report-to").fill("2026-12-19");
  await expect(page.getByTestId("report-period-error")).toContainText("No se puede reportar un periodo futuro.");
  await page.getByTestId("report-to").fill("2026-12-15");
  await expect(page.getByTestId("report-period-error")).toHaveCount(0);
  await expect.poll(() => a.queries.at(-1)).toBe("?from=2026-12-10&to=2026-12-15");
});

test("S8-03 (4): Descargar PDF va con Authorization y baja un blob; sin enlaces con token ni MinIO", async ({ page }) => {
  let auth: string | undefined;
  let pdfQuery = "";
  const a = api((route) => route.fulfill({ json: report() }), {
    "GET /board/boards/*/work-report/pdf": (route) => {
      auth = route.request().headers()["authorization"];
      pdfQuery = new URL(route.request().url()).search;
      return route.fulfill({ status: 200, contentType: "application/pdf", body: Buffer.from("%PDF-1.4\n%%EOF\n") });
    },
  });
  await open(page, a.map);
  await expect(page.getByTestId("report-task-t3")).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("report-pdf").click()]);
  expect(download.suggestedFilename()).toBe("reporte-trabajo-torres-del-sol-2026-12.pdf");
  expect(auth).toMatch(/^Bearer /);
  expect(pdfQuery).toBe("?from=2026-12-01&to=2026-12-31");
  await expect(page.getByTestId("toast").last()).toContainText("Reporte descargado");
  const hrefs = await page.locator("a[href]").evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
  expect(hrefs.filter((h) => /token|jwt|minio|X-Amz/i.test(h))).toEqual([]);
});

test("S9-02 (ARQ-54/57/58): 429 del PDF con mensaje claro; una sola petición por foto; Pendientes = sin iniciar", async ({ page }) => {
  const fileHits: Record<string, number> = {};
  const logs: string[] = [];
  page.on("console", (m) => logs.push(m.text()));
  const a = api((route) => route.fulfill({ json: report({
    pending: [
      { id: "t1", title: "Reparar fuga en la cisterna", status: "IN_PROGRESS", assigneeName: null, dueDate: "2026-12-12", overdue: true, daysOverdue: 6 },
      { id: "t4", title: "Revisar bomba de la alberca", status: "OPEN", assigneeName: null, dueDate: null, overdue: false, daysOverdue: 0 },
    ],
  }) }), {
    "GET /board/boards/*/work-report/pdf": (route) => route.fulfill({ status: 429, json: { code: "REPORT_BUSY", status: 429 } }),
    "GET /files/orgs/*/boards/*/task-attachment/*": (route) => {
      const k = new URL(route.request().url()).pathname;
      fileHits[k] = (fileHits[k] ?? 0) + 1;
      return file(route);
    },
  });
  await open(page, a.map);
  await expect(page.getByTestId("report-task-t3")).toBeVisible();
  // ARQ-58: la en curso vencida no se cuenta en el pie del KPI de pendientes sin iniciar
  await expect(page.getByTestId("report-kpi-pending")).toContainText("Ninguna vencida");
  await page.getByTestId("report-pdf").click();
  await expect(page.getByTestId("toast").last()).toContainText("Ya se están generando otros reportes de tu empresa");
  await expect(page.getByTestId("report-pdf")).toBeEnabled();
  // ARQ-57: pulsar "Descargar PDF" re-renderiza la pantalla y no vuelve a pedir las fotos; nada de URLs en consola
  expect(Object.keys(fileHits).length).toBeGreaterThan(0);
  expect(Object.values(fileHits).every((n) => n === 1)).toBe(true);
  expect(logs.filter((l) => /\/files\/|orgs\/[0-9a-f]{24}/.test(l))).toEqual([]);
});

test("S8-03 (5): D-6 error con Reintentar, 403 sin Reintentar y vacío", async ({ page }) => {
  let fail = true;
  const a = api((route) => (fail ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: report() })));
  await open(page, a.map);
  await expect(page.getByTestId("report-error")).toContainText("No pudimos generar el reporte.");
  fail = false;
  await page.getByRole("button", { name: /Reintentar/ }).click();
  await expect(page.getByTestId("report-task-t3")).toBeVisible();

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockApi(page, api((route) => route.fulfill({ status: 403, json: {} })).map);
  await page.reload();
  await expect(page.getByTestId("report-forbidden")).toContainText("No tienes acceso a este condominio");
  await expect(page.getByRole("button", { name: /Reintentar/ })).toHaveCount(0);

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockApi(page, api((route) => route.fulfill({ json: report({ done: [], pending: [], summary: { done: 0, inProgress: 0, open: 0, overdue: 0, avgCloseDays: null, doneWithBeforeAfter: 0 } }) })).map);
  await page.reload();
  await expect(page.getByTestId("report-empty")).toContainText("Sin trabajo registrado en diciembre 2026");
  await expect(page.getByTestId("report-pdf")).toBeEnabled();
});

test("S8-03 (5): más de 60 tareas muestra el aviso del PDF y 'Ver más' de 20 en 20", async ({ page }) => {
  const base = report().done[0];
  const many = Array.from({ length: 61 }, (_, i) => ({ ...base, id: `x${i}`, title: `Tarea ${i + 1}` }));
  const a = api((route) => route.fulfill({ json: report({ done: many, truncated: true }) }));
  await open(page, a.map);
  await expect(page.getByTestId("report-truncated")).toContainText("primeras 60 tareas");
  await expect(page.locator("[data-testid^='report-task-']")).toHaveCount(20);
  await page.getByTestId("report-more").click();
  await expect(page.locator("[data-testid^='report-task-']")).toHaveCount(40);
});

test("S8-03 (6): Reportes descarga el CSV real y abre el reporte del condominio elegido (ARQ-25; S9-05: desde la fila de Trabajo)", async ({ page }) => {
  const a = api((route) => route.fulfill({ json: report() }), {
    "GET /board/reports": { body: { open: 2, inProgress: 1, overdue: 1, doneInPeriod: 1, avgCloseDays: 6.1,
      perDayDone: [{ date: "2026-12-14", done: 1 }],
      byBoard: [{ boardId: d.BOARD, open: 2, inProgress: 1, overdue: 1, doneInPeriod: 1 }, { boardId: d.BOARD2, open: 0, inProgress: 0, overdue: 0, doneInPeriod: 0 }] } },
    "GET /board/reports/export/csv": (route) => route.fulfill({ status: 200, contentType: "text/csv", body: "a,b\n1,2\n" }),
    "/billing/stats/collection-by-board": { body: [] },
    "/billing/stats/expenses-by-board": { body: [] },
  });
  const res = await open(page, a.map, "/reports?tab=work");
  await expect(page.getByTestId(`reports-work-report-${d.BOARD2}`)).toBeVisible();
  await expect(page.getByText("Actividad reciente ▾")).toHaveCount(0);
  await expect(page.getByText("Mapa de calor por día y hora")).toHaveCount(0);
  await expect(page.getByText("Atraso por antigüedad")).toHaveCount(0);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("reports-csv").click()]);
  expect(download.suggestedFilename()).toBe("trabajo-2026-12.csv");
  expect(res.log.filter((r) => r.path === "/board/reports/export")).toEqual([]);
  expect(res.log.filter((r) => r.path === "/board/reports/export/csv")).toHaveLength(1);

  await page.getByTestId(`reports-work-report-${d.BOARD2}`).click();
  await expect(page.getByTestId("board-report")).toBeVisible();
  expect(page.url()).toContain(`boardId=${d.BOARD2}`);
});
