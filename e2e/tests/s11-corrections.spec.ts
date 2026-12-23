// S11-07 (ronda de correcciones del Sprint 11): ARQ-72 (la reservación de hoy aparece en "Hoy" del administrador,
// antes y después de las 18:00 CDMX) y ARQ-60b (Incidencias y Reservas del operativo en /operativo/…; las URLs viejas
// lo redirigen y las del condómino no chocan).
import { expect, test, type Page, type Route } from "@playwright/test";
import { assertDodVisual, fixClock, login, mockApi } from "../fixtures/harness";
import * as d from "../fixtures/data";
import { financeReport, residentsReport } from "../fixtures/finance";
import { NOW, T, adminQs, staffApi } from "../fixtures/staff";
import { openCondo } from "../fixtures/condo";

/* ---------------- ARQ-72 ---------------- */

const resToday = [
  { id: "t1", boardId: T, amenityId: "am1", unitId: "un1", date: "2026-12-23", startTime: "19:00", endTime: "20:00", peopleCount: 3, status: "CONFIRMED" },
  { id: "t2", boardId: T, amenityId: "am2", unitId: "un2", date: "2026-12-29", startTime: "18:00", endTime: "22:00", peopleCount: 20, status: "CONFIRMED" },
  { id: "t3", boardId: T, amenityId: "am1", unitId: "un2", date: "2026-12-22", startTime: "10:00", endTime: "11:00", peopleCount: 2, status: "CONFIRMED" },
];

/** Servidor simulado con límites INCLUSIVOS (lo que hace ahora board-api): from ≤ fecha ≤ to. */
function inclusiveServer(seen: string[]) {
  return (route: Route) => {
    const q = new URL(route.request().url()).searchParams;
    const from = q.get("from") ?? "", to = q.get("to") ?? "";
    seen.push(`${from}..${to}`);
    return route.fulfill({ json: resToday.filter((r) => r.date >= from && r.date <= to) });
  };
}

async function openAdminReservations(page: Page, clock: string) {
  await fixClock(page, clock);
  await login(page, "ADMINISTRADOR");
  const seen: string[] = [];
  const a = staffApi("ADMINISTRADOR", { [`GET /board/boards/${T}/reservations`]: inclusiveServer(seen) });
  await mockApi(page, a.map);
  await page.goto(`/board-amenities?${adminQs()}&tab=reservations`);
  await expect(page.getByTestId("common-tab-reservations")).toHaveAttribute("aria-selected", "true");
  return seen;
}

for (const [label, clock] of [
  ["antes de las 18:00 CDMX (14:00)", "2026-12-23T20:00:00Z"],
  ["después de las 18:00 CDMX (19:30, ya es 24 dic en UTC)", "2026-12-24T01:30:00Z"],
] as const) {
  test(`ARQ-72: administrador, filtro 'Hoy' ${label} → pide el 23 dic y muestra la reservación de hoy`, async ({ page }) => {
    const seen = await openAdminReservations(page, clock);
    // "Próximos 7 días" (por defecto) = hoy..hoy+6: incluye hoy y el último día (29 dic)
    await expect(page.getByTestId("reservations-table")).toBeVisible();
    expect(seen[0]).toBe("2026-12-23..2026-12-29");
    await expect(page.getByTestId("reservations-table")).toContainText("23 dic");
    await expect(page.getByTestId("reservations-table")).toContainText("29 dic");
    await page.getByTestId("reservations-period").selectOption("today");
    await expect.poll(() => seen.at(-1)).toBe("2026-12-23..2026-12-23");
    const table = page.getByTestId("reservations-table");
    await expect(table).toContainText("Alberca");
    await expect(table).toContainText("Casa 1");
    await expect(table).not.toContainText("Salón de fiestas");
    await expect(page.getByTestId("reservations-empty")).toHaveCount(0);
    await assertDodVisual(page);
  });
}

/* ---------------- ARQ-60b ---------------- */

async function openOperator(page: Page, url: string) {
  await fixClock(page, NOW);
  await login(page, "OPERATIVO");
  await mockApi(page, staffApi("OPERATIVO").map);
  await page.goto(url);
}

test("ARQ-60b: el operativo abre /operativo/incidencias y /operativo/reservas directo", async ({ page }) => {
  await openOperator(page, "/operativo/incidencias");
  await expect(page.getByTestId("op-incidents")).toBeVisible();
  await expect(page.getByTestId("co-incidents")).toHaveCount(0);
  await page.goto("/operativo/reservas");
  await expect(page.getByTestId("op-reservations")).toBeVisible();
  await expect(page.getByTestId("co-reservations")).toHaveCount(0);
  await expect(page).toHaveURL(/\/operativo\/reservas$/);
});

test("ARQ-60b: el operativo con la URL vieja (/incidencias, /reservas) termina en la suya", async ({ page }) => {
  await openOperator(page, "/incidencias");
  await expect(page).toHaveURL(/\/operativo\/incidencias$/);
  await expect(page.getByTestId("op-incidents")).toBeVisible();
  await expect(page.getByTestId("co-incidents")).toHaveCount(0);
  await page.goto("/reservas");
  await expect(page).toHaveURL(/\/operativo\/reservas$/);
  await expect(page.getByTestId("op-reservations")).toBeVisible();
});

test("ARQ-60b: el menú y el Inicio del operativo llevan a /operativo/…", async ({ page }) => {
  await openOperator(page, "/pagos");
  await page.getByTestId("op-payments").waitFor();
  const menu = page.getByTestId("topbar-menu");
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("link", { name: /Incidencias$/ }).first().click();
  await expect(page).toHaveURL(/\/operativo\/incidencias$/);
  await expect(page.getByTestId("op-incidents")).toBeVisible();
});

test("ARQ-60b: el condómino abre /incidencias y /reservas directo y ve las suyas", async ({ page }) => {
  await openCondo(page);
  await page.goto("/incidencias");
  await expect(page.getByTestId("co-incidents")).toBeVisible();
  await expect(page.getByTestId("op-incidents")).toHaveCount(0);
  await expect(page).toHaveURL(/\/incidencias$/);
  await page.goto("/reservas");
  await expect(page.getByTestId("co-reservations")).toBeVisible();
  await expect(page.getByTestId("op-reservations")).toHaveCount(0);
  await expect(page).toHaveURL(/\/reservas$/);
});

/* ---------------- S11-REV-01 / S11-REV-03: KPIs del reporte financiero ---------------- */

const KPIS = ["fin-kpi-income", "fin-kpi-expenses", "fin-kpi-net", "fin-kpi-cumulative"];

/** Cada monto de KPI cabe en una sola línea (alto del texto ≤ 1.5 × su line-height) y no desborda su tarjeta. */
async function kpiAmountsOnOneLine(page: Page) {
  for (const id of KPIS) {
    const r = await page.getByTestId(id).evaluate((card) => {
      const label = card.querySelector('[aria-label*=": $"], [aria-label*=": -$"], [aria-label*=": "]') as HTMLElement | null;
      const el = label!;
      const cs = getComputedStyle(el);
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
      return { text: el.textContent, h: el.getBoundingClientRect().height, lh, over: el.scrollWidth - card.clientWidth };
    });
    expect(r.h, `${id} (${r.text}) en una línea`).toBeLessThanOrEqual(r.lh * 1.5);
    expect(r.over, `${id} no desborda`).toBeLessThanOrEqual(0);
  }
}

test("S11-REV-01: reporte financiero de administración — montos de los KPIs sin partir (390 px y escritorio)", async ({ page }) => {
  await fixClock(page, "2026-12-18T16:42:00Z");
  await login(page, "ADMINISTRADOR");
  // montos grandes a propósito: el caso que se partía era "$30,000.00"; aquí 6 cifras
  const big = financeReport();
  (big as any).income.total = 118500.5;
  await mockApi(page, {
    "/auth/me": { body: d.me("ADMINISTRADOR", "Ana Ruiz") },
    "/board/boards": { body: { content: d.boards } },
    "GET /board/boards/*/financial-report": { body: big },
  });
  await page.goto(`/board-finance-report?boardId=${d.BOARD}&orgId=${d.ORG}&boardName=Torres%20del%20Sol&period=2026-12`);
  await expect(page.getByTestId("fin-kpi-income")).toContainText("$118,500.50");
  await kpiAmountsOnOneLine(page);
});

test("S11-REV-01 / S11-REV-03: Finanzas del condómino — KPIs sin partir y, en escritorio, rejilla 2×2", async ({ page }, info) => {
  await openCondo(page, { "GET /board/boards/*/financial-report": { body: residentsReport({ cutoffDate: "2026-12-22" }) } });
  await page.goto("/finanzas");
  await expect(page.getByTestId("fin-kpi-income")).toContainText("$30,000.00");
  await kpiAmountsOnOneLine(page);
  if (info.project.name === "desktop") {
    const boxes = await Promise.all(KPIS.map((id) => page.getByTestId(id).boundingBox()));
    const w = boxes.map((b) => Math.round(b!.width));
    expect(Math.max(...w) - Math.min(...w), "las 4 tarjetas del mismo ancho (2×2)").toBeLessThanOrEqual(2);
    expect(Math.round(boxes[0]!.y)).toBe(Math.round(boxes[1]!.y));
    expect(Math.round(boxes[2]!.y)).toBe(Math.round(boxes[3]!.y));
  }
});
