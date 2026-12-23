// S11-06 (sprint-11-diseno-reporte-financiero.md §9): reporte financiero mensual para el comité (administración) con
// la API simulada. Reloj 18 dic 2026 10:42 CDMX. Capturas "después" con CAPTURE_DIR=<carpeta>.
import { expect, test, type Page, type Route } from "@playwright/test";
import * as d from "../fixtures/data";
import { FIN_INTERNALS, UNIT_TOP, emptyReport, financeReport } from "../fixtures/finance";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";

const URL_ = (period = "2026-12") => `/board-finance-report?boardId=${d.BOARD}&orgId=${d.ORG}&boardName=Torres%20del%20Sol&period=${period}`;

function api(reply: (route: Route) => Promise<void> | void, extra: ApiMap = {}, role: d.Role = "ADMINISTRADOR") {
  const queries: string[] = [];
  const map: ApiMap = {
    "/auth/me": { body: d.me(role, "Ana Ruiz") },
    "/board/boards": { body: { content: d.boards } },
    "GET /board/boards/*/financial-report": (route) => { queries.push(new URL(route.request().url()).search); return reply(route); },
    ...extra,
  };
  return { map, queries };
}
const ok = (body: unknown) => (route: Route) => route.fulfill({ json: body });

async function open(page: Page, map: ApiMap, url = URL_(), role: d.Role = "ADMINISTRADOR") {
  await fixClock(page, "2026-12-18T16:42:00Z");
  await login(page, role);
  const res = await mockApi(page, map);
  await page.goto(url);
  return res;
}

async function noInternals(page: Page) {
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(FIN_INTERNALS);
  expect(text).not.toMatch(/\b[0-9a-f]{24}\b/);
  expect(text).not.toMatch(/\d{4}-\d{2}(?!\d)/);
  expect(text).not.toMatch(/T\d\d:/);
  expect(text).not.toMatch(/\bboard\b|fondo/i);
  expect(text.replace(/[\u00A9\u00AE\u2122]/g, "")).not.toMatch(/\p{Extended_Pictographic}/u);
}

async function capture(page: Page, name: string, project: string) {
  const dir = process.env.CAPTURE_DIR;
  if (!dir) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dir}/despues-${name}-${project === "mobile" ? "movil" : "desktop"}.png`, fullPage: true });
}

test("S11-06 (2–6, 9, 12): resumen, ingresos, categorías, cuotas, morosidad y comprobantes del mes en curso", async ({ page }, info) => {
  const a = api(ok(financeReport()));
  await open(page, a.map);
  await expect(page.getByTestId("finance-report")).toContainText("Torres del Sol · Para el comité y la asamblea");
  await expect(page.getByTestId("fin-in-progress")).toContainText("Diciembre 2026 aún no termina: las cifras son al 18 de diciembre de 2026 y pueden cambiar.");
  await expect(page.getByTestId("fin-cutoff")).toHaveCount(0);
  // 2. KPIs
  await expect(page.getByTestId("fin-kpi-income")).toContainText("$30,000.00");
  await expect(page.getByTestId("fin-kpi-income")).toContainText("20 pagos conciliados");
  await expect(page.getByTestId("fin-kpi-expenses")).toContainText("$25,000.00");
  await expect(page.getByTestId("fin-kpi-expenses")).toContainText("4 egresos · 3 con comprobante");
  await expect(page.getByTestId("fin-kpi-net")).toContainText("$5,000.00");
  await expect(page.getByTestId("fin-kpi-net-state")).toContainText("Superávit");
  await expect(page.getByTestId("fin-kpi-cumulative")).toContainText("Acumulado desde sep 2026");
  await expect(page.getByTestId("fin-kpi-cumulative")).toContainText("Sin saldo inicial: solo lo registrado en Condomina.");
  await expect(page.getByTestId("fin-sentence")).toHaveText("En diciembre 2026 entraron $30,000.00 y se pagaron $25,000.00: quedaron $5,000.00.");
  await expect(page.getByTestId("fin-opening-missing")).toContainText("Registra el saldo con el que empezó el condominio");
  // 3. Ingresos por concepto (la suma coincide) y pago por conciliar en singular
  const inc = page.getByTestId("fin-income");
  for (const t of ["Cuotas de mantenimiento de diciembre 2026", "$24,000.00", "Adeudos de meses anteriores", "$4,500.00", "Saldo a favor de unidades", "$1,500.00", "Total", "$30,000.00", "80.0 %"]) {
    await expect(inc).toContainText(t);
  }
  await expect(page.getByTestId("fin-pending-reconciliation")).toHaveText("Además hay 1 pago por conciliar por $1,500.00; se contará cuando se concilie.");
  // 4. Categorías en orden y cuotas del mes
  const cats = page.getByTestId("fin-categories-chart-item");
  await expect(cats.nth(0)).toContainText("Nómina");
  await expect(cats.nth(1)).toContainText("Servicios");
  await expect(cats.nth(2)).toContainText("Mantenimiento");
  expect(await page.getByTestId("fin-categories-chart").getAttribute("aria-label")).toContain("Nómina 48 %, Servicios 39 %");
  const ch = page.getByTestId("fin-charges");
  await expect(ch).toContainText("Total");
  await expect(page.getByTestId("fin-charges-rate-total")).toContainText("80.0 % · Regular");
  await expect(ch).toContainText("$6,000.00");
  // 5. Morosidad
  await expect(page.getByTestId("fin-delinquency-units")).toHaveText("4 de 20 (20 %)");
  await expect(page.getByTestId("fin-delinquency-amount")).toHaveText("$7,500.00");
  const aging = page.getByTestId("fin-aging");
  for (const t of ["1 a 30 días", "31 a 60 días", "61 a 90 días", "Más de 90 días", "$6,000.00"]) await expect(aging).toContainText(t);
  const units = page.getByTestId("fin-delinquency-table");
  await expect(units).toBeVisible();
  await expect(units.getByTestId(/fin-delinquency-table-row-/).first()).toContainText("Casa 20");
  await expect(page.getByTestId(`fin-delinquency-table-row-${UNIT_TOP}`)).toContainText("Ana López");
  await expect(units).toContainText("Sin propietario");
  // 6. Egresos y comprobantes
  await expect(page.getByTestId("fin-no-receipt-e1")).toContainText("Sin comprobante");
  await expect(page.getByTestId("fin-receipt-e2")).toContainText("recibo-luz.pdf");
  await expect(page.getByTestId("fin-expenses-notice")).toHaveText("Los condóminos ven la fecha, el concepto, la categoría y el monto; no ven el proveedor ni los archivos.");
  await expect(page.getByTestId("fin-expenses")).toContainText("Impermeabilizantes del Norte");
  expect(a.queries).toEqual(["?period=2026-12"]);
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "finance-report", info.project.name);
});

test("S11-06 (2): déficit en tono error con el signo escrito", async ({ page }) => {
  const r = financeReport({ expenses: { ...(financeReport() as any).expenses, total: 31200.0 } });
  await open(page, api(ok(r)).map);
  await expect(page.getByTestId("fin-kpi-net")).toContainText("-$1,200.00");
  await expect(page.getByTestId("fin-kpi-net-state")).toContainText("Déficit");
  await expect(page.getByTestId("fin-sentence")).toContainText("faltaron $1,200.00");
});

test("S11-06 (7): otro mes hace UNA petición con su periodo y muestra el cierre", async ({ page }) => {
  const a = api((route) => {
    const p = new URL(route.request().url()).searchParams.get("period");
    return route.fulfill({ json: p === "2026-11" ? financeReport({ period: "2026-11", cutoffDate: "2026-11-30", inProgress: false }) : financeReport() });
  });
  await open(page, a.map);
  await expect(page.getByTestId("fin-in-progress")).toBeVisible();
  await page.getByTestId("fin-period").selectOption("2026-11");
  await expect(page.getByTestId("fin-cutoff")).toHaveText("Cifras al cierre del 30 de noviembre de 2026.");
  await expect(page.getByTestId("fin-in-progress")).toHaveCount(0);
  expect(a.queries).toEqual(["?period=2026-12", "?period=2026-11"]);
  await expect(page).toHaveURL(/period=2026-11/);
});

test("S11-06 (10): 500 → error con Reintentar; 403 sin Reintentar; mes vacío con PDF; 429 del PDF", async ({ page }) => {
  let status = 500;
  let body: unknown = {};
  const a = api((route) => route.fulfill({ status, json: body }), {
    "GET /board/boards/*/financial-report/pdf": (route) => route.fulfill({ status: 429, json: { code: "REPORT_BUSY", status: 429 } }),
  });
  await open(page, a.map);
  await expect(page.getByTestId("fin-error")).toContainText("No pudimos generar el reporte financiero.");
  status = 200; body = emptyReport();
  await page.getByTestId("fin-error").getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByTestId("fin-empty")).toContainText("Sin movimientos en diciembre 2026");
  await expect(page.getByTestId("fin-pdf")).toBeEnabled();
  await page.getByTestId("fin-pdf").click();
  await expect(page.getByTestId("toast").last()).toContainText("Ya se están generando otros reportes de tu empresa");
  status = 403;
  await page.getByTestId("fin-period").selectOption("2026-10");
  await expect(page.getByTestId("fin-forbidden")).toContainText("No tienes acceso a este condominio");
  await expect(page.getByTestId("fin-forbidden").getByRole("button", { name: "Reintentar" })).toHaveCount(0);
  await expect(page.getByTestId("fin-pdf")).toBeDisabled();
});

test("S11-06 (11): los dos PDFs con token → blob; el de residentes pide audience=residents", async ({ page }) => {
  const pdfs: { q: string; auth?: string }[] = [];
  const a = api(ok(financeReport()), {
    "GET /board/boards/*/financial-report/pdf": (route) => {
      pdfs.push({ q: new URL(route.request().url()).search, auth: route.request().headers()["authorization"] });
      return route.fulfill({ status: 200, contentType: "application/pdf", body: Buffer.from("%PDF-1.4\n%%EOF\n") });
    },
  });
  await open(page, a.map);
  await expect(page.getByTestId("fin-kpi-income")).toContainText("$30,000.00");
  const [one] = await Promise.all([page.waitForEvent("download"), page.getByTestId("fin-pdf").click()]);
  expect(one.suggestedFilename()).toBe("reporte-financiero-torres-del-sol-2026-12.pdf");
  await expect(page.getByTestId("toast").last()).toContainText("Reporte descargado");
  const [two] = await Promise.all([page.waitForEvent("download"), page.getByTestId("fin-pdf-residents").click()]);
  expect(two.suggestedFilename()).toBe("reporte-financiero-residentes-torres-del-sol-2026-12.pdf");
  expect(pdfs.map((p) => p.q)).toEqual(["?period=2026-12", "?period=2026-12&audience=residents"]);
  for (const p of pdfs) expect(p.auth).toMatch(/^Bearer /);
  const hrefs = await page.locator("a[href]").evaluateAll((as) => as.map((x) => (x as HTMLAnchorElement).href));
  expect(hrefs.filter((h) => /token=|minio|X-Amz/i.test(h))).toEqual([]);
});

test("S11-06 saldo inicial: el ADMINISTRADOR lo registra con confirmación y el reporte muestra saldo inicial y final", async ({ page }) => {
  let withOpening = false;
  const puts: unknown[] = [];
  const opening = { amount: 10000.5, asOf: "2026-09-01", setAt: "2026-12-18T16:40:00Z", setByName: "Ana Ruiz" };
  const a = api((route) => route.fulfill({ json: withOpening
    ? financeReport({ balance: { mode: "OPENING", opening, monthOpening: 34000.5, monthClosing: 39000.5, cumulative: null } })
    : financeReport() }), {
    "PUT /board/boards/*/opening-balance": (route) => {
      puts.push(route.request().postDataJSON());
      withOpening = true;
      return route.fulfill({ json: { amount: 10000.5, asOf: "2026-09-01" } });
    },
  });
  await open(page, a.map);
  await page.getByTestId("fin-opening-register").click();
  const dlg = page.getByTestId("fin-opening-dialog");
  await expect(dlg).toContainText("Registrar saldo inicial");
  await page.getByTestId("fin-opening-amount").fill("abc");
  await page.getByTestId("fin-opening-save").click();
  await expect(page.getByTestId("fin-opening-error")).toContainText("monto válido");
  await page.getByTestId("fin-opening-amount").fill("10,000.50");
  // S11-07 (S11-REV-04): propone el primer mes con movimientos (acumulado desde sep 2026), no el mes actual
  await expect(page.getByTestId("fin-opening-date")).toHaveValue("2026-09-01");
  await page.getByTestId("fin-opening-date").selectOption("2026-09-01");
  await assertDodVisual(page);
  await page.getByTestId("fin-opening-save").click();
  await expect(page.getByTestId("fin-opening-confirm")).toContainText("¿Guardar un saldo inicial de $10,000.50 al 1 de septiembre de 2026?");
  expect(puts).toEqual([]);
  await page.getByTestId("fin-opening-save").click();
  await expect(page.getByTestId("toast").last()).toContainText("Saldo inicial guardado");
  expect(puts).toEqual([{ amount: "10000.50", asOf: "2026-09-01" }]);
  await expect(page.getByTestId("fin-kpi-cumulative")).toContainText("Saldo final del mes");
  await expect(page.getByTestId("fin-kpi-cumulative")).toContainText("$39,000.50");
  await expect(page.getByTestId("fin-balance-opening")).toContainText("$34,000.50");
  await expect(page.getByTestId("fin-balance-closing")).toContainText("$39,000.50");
  await expect(page.getByTestId("fin-opening-caption")).toContainText("Incluye el saldo inicial de $10,000.50 al 1 de septiembre de 2026. Registrado por Ana Ruiz el 18 dic 2026, 10:40.");
  await expect(page.getByTestId("fin-opening-missing")).toHaveCount(0);
  await expect(page.getByTestId("fin-opening-edit")).toBeVisible();
  await noInternals(page);
});

test("S11-06 saldo inicial: mes anterior a la fecha de corte y SUPERVISOR solo lo ve", async ({ page }) => {
  const before = financeReport({ period: "2026-08", cutoffDate: "2026-08-31", inProgress: false, canEditOpeningBalance: false,
    balance: { mode: "BEFORE_OPENING", opening: { amount: 10000, asOf: "2026-09-01", setAt: "2026-12-18T16:40:00Z", setByName: "Ana Ruiz" } } });
  await open(page, api(ok(before), {}, "SUPERVISOR").map, URL_("2026-08"), "SUPERVISOR");
  await expect(page.getByTestId("fin-before-opening")).toContainText("Sin datos antes del 1 de septiembre de 2026");
  await expect(page.getByTestId("fin-kpi-cumulative")).toContainText("Sin datos antes del 1 de septiembre de 2026");
  await expect(page.getByTestId("fin-opening-edit")).toHaveCount(0);
  await expect(page.getByTestId("fin-opening-register")).toHaveCount(0);
});

test("S11-06 saldo inicial: un cambio simultáneo (409) se explica y no cierra el Dialog", async ({ page }) => {
  const a = api(ok(financeReport()), {
    "PUT /board/boards/*/opening-balance": (route) => route.fulfill({ status: 409, json: { code: "OPENING_BALANCE_CHANGED", status: 409 } }),
  });
  await open(page, a.map);
  await page.getByTestId("fin-opening-register").click();
  await page.getByTestId("fin-opening-amount").fill("-500");
  await page.getByTestId("fin-opening-save").click();
  await expect(page.getByTestId("fin-opening-confirm")).toContainText("-$500.00");
  await page.getByTestId("fin-opening-save").click();
  await expect(page.getByTestId("fin-opening-error")).toContainText("Alguien más cambió el saldo inicial");
});
