// S4-03 (ARQ-29) + S5-03 (S3-08, ARQ-30, ARQ-37): "Cobranza" del administrador con la API simulada.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";

const url = `/board-billing?boardId=${d.BOARD}&orgId=${d.ORG}&boardName=Torres%20del%20Sol`;

const schedule = { id: "fs1", name: "Cuota de mantenimiento mensual", amount: 1800, currency: "MXN", frequency: "MONTHLY", dueDayOfPeriod: 10, active: true };
const boardCharges = d.charges.map((c) => ({ ...c, unitId: d.UNIT, boardId: d.BOARD, type: "REGULAR" }));
// chargeIds ausente en uno (ARQ-37: sin pantalla en blanco) y con comprobante en otro.
const pendingPayments = [
  { id: "pp1", unitId: d.UNIT, amount: "1800.00", method: "TRANSFER", reconciliationStatus: "PENDING", createdAt: "2026-12-10T17:00:00Z", chargeIds: ["ch2"], receiptFileId: "r1" },
  { id: "pp2", unitId: d.UNIT, amount: "900.00", method: "CASH", reconciliationStatus: "PENDING", createdAt: "2026-12-12T17:00:00Z" },
];

function billingApi(over: ApiMap = {}): ApiMap {
  return {
    "/auth/me": { body: d.me("ADMINISTRADOR") },
    "GET /billing/boards/*/schedules": { body: [schedule] },
    "GET /board/boards/*/units": { body: d.units },
    "GET /billing/charges": { body: { content: boardCharges, totalElements: boardCharges.length } },
    "GET /billing/payments": { body: { content: pendingPayments, totalElements: pendingPayments.length } },
    "GET /billing/account-statement": { body: d.statement(d.summary, d.charges, d.payments.map((p) => ({ ...p, chargeIds: [] }))) },
    ...over,
  };
}

async function open(page: Page, over: ApiMap = {}, query = "") {
  await fixClock(page);
  await login(page, "ADMINISTRADOR");
  const api = await mockApi(page, billingApi(over));
  await page.goto(url + query);
  await expect(page.getByTestId("board-billing")).toBeVisible();
  return api;
}

/** Contraste texto/fondo del botón, con la opacidad efectiva (WCAG 2.x, fórmula de luminancia relativa). */
async function buttonContrast(btn: Locator) {
  return btn.evaluate((el) => {
    const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const label = Array.from(el.querySelectorAll<HTMLElement>("*")).find((n) => n.childElementCount === 0 && n.textContent?.trim());
    const s = getComputedStyle(el);
    const fg = lum(rgb(getComputedStyle(label ?? el).color));
    const bg = lum(rgb(s.backgroundColor));
    return { ratio: (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05), opacity: Number(s.opacity) };
  });
}

/** Tamaños de letra (px) de todo texto visible dentro del contenedor. */
async function fontSizes(scope: Locator) {
  return scope.evaluate((root) =>
    Array.from(root.querySelectorAll<HTMLElement>("*"))
      .filter((n) => Array.from(n.childNodes).some((c) => c.nodeType === 3 && c.textContent?.trim()) && n.offsetParent !== null)
      .map((n) => ({ text: n.textContent?.trim().slice(0, 30), px: parseFloat(getComputedStyle(n).fontSize) })),
  );
}

async function axeContrast(page: Page, selector: string) {
  const r = await new AxeBuilder({ page: page as never }).include(selector).withTags(["wcag2a", "wcag2aa"]).analyze();
  return r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}

test("S4-03: 'Generar cargos' deshabilitado sin cuota ≥ 3:1, sin opacidad, y EmptyState 'Configurar cuota'", async ({ page }) => {
  await open(page, { "GET /billing/boards/*/schedules": { body: [] } });
  const btn = page.getByTestId("billing-generate-btn");
  await expect(btn).toHaveAttribute("aria-disabled", "true");
  const c = await buttonContrast(btn);
  expect(c.opacity, "sin opacidad encima del estado deshabilitado").toBe(1);
  expect(c.ratio, "contraste del botón deshabilitado").toBeGreaterThanOrEqual(3);
  expect((await fontSizes(btn)).filter((f) => f.px < 12)).toEqual([]);
  expect(await axeContrast(page, '[data-testid="billing-generate-btn"]')).toEqual([]);

  const empty = page.getByTestId("billing-empty-schedule");
  await expect(empty).toContainText("Aún no hay cuota configurada");
  await empty.getByRole("button", { name: "Configurar cuota" }).click();
  await expect(page.getByTestId("billing-tab-schedule")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("fee-schedule-d7-help")).toBeVisible();
});

test("S4-03: chips de método de pago a ≥ 12 px, en español y sin violaciones de contraste", async ({ page }) => {
  await open(page);
  await page.getByTestId("billing-register-open").click();
  await page.getByTestId(`billing-unit-${d.UNIT}`).click();
  const chip = page.getByTestId("billing-method-TRANSFER");
  await expect(chip).toBeVisible();
  await expect(chip).toHaveText("Transferencia");
  for (const m of ["TRANSFER", "CARD", "CASH", "OTHER"]) {
    const sizes = await fontSizes(page.getByTestId(`billing-method-${m}`));
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.filter((f) => f.px < 12), `chip ${m}`).toEqual([]);
  }
  const chips = await axeContrast(page, '[data-testid^="billing-method-"]');
  expect(chips.filter((v) => v.startsWith("color-contrast")), "contraste de los chips").toEqual([]);
});

test("S5-03: migas, acciones, pestañas con contador y tabla de cargos; DoD visual (sin enums, axe, 44 px)", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("navigation", { name: "Migas de pan" })).toContainText("Condominios");
  await expect(page.getByRole("navigation", { name: "Migas de pan" })).toContainText("Torres del Sol");
  await expect(page.getByRole("navigation", { name: "Migas de pan" })).toContainText("Cobranza");
  await expect(page.getByTestId("billing-generate-btn")).toBeEnabled();
  await expect(page.getByTestId("billing-register-open")).toBeVisible();
  await expect(page.getByTestId("billing-tab-charges")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("billing-tab-reconciliation")).toContainText("Pagos por conciliar (2)");
  await expect(page.getByTestId("billing-charges-table")).toContainText("Cuota de mantenimiento noviembre 2026");
  await expect(page.getByTestId("billing-charges-table")).toContainText("Torre A-302");
  await assertDodVisual(page); // incluye la regla nested-interactive de axe (ARQ-37)
});

test("S5-03: filtros de estado piden la lista con el estado (Vencidos → OVERDUE)", async ({ page }) => {
  const seen: string[] = [];
  await open(page, {
    "GET /billing/charges": async (route: Route) => {
      seen.push(new URL(route.request().url()).searchParams.get("status") ?? "ALL");
      await route.fulfill({ json: { content: boardCharges.filter((c) => c.status === "OVERDUE"), totalElements: 1 } });
    },
  });
  await page.getByTestId("billing-filter-OVERDUE").click();
  await expect(page.getByTestId("billing-filter-OVERDUE")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => seen).toContain("OVERDUE");
});

test("S5-03 (visual 4): rechazo con motivo obligatorio → Dialog destructivo, envía reason y muestra Toast", async ({ page }) => {
  let body: any = null;
  await open(page, {
    "POST /billing/payments/*/reconcile": async (route: Route) => {
      body = route.request().postDataJSON();
      await route.fulfill({ json: { ...pendingPayments[0], reconciliationStatus: "REJECTED", rejectionReason: body.reason } });
    },
  }, "&tab=reconciliation");
  await expect(page.getByTestId("billing-tab-reconciliation")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("billing-payment-pp2")).toContainText("cubre 0 cargos"); // chargeIds ausente: sin pantalla en blanco
  await page.getByTestId("billing-reject-pp1").click();
  const dialog = page.getByTestId("reject-dialog");
  await expect(dialog).toContainText("¿Rechazar este pago?");
  const confirm = page.getByTestId("reject-confirm");
  await expect(confirm).toHaveAttribute("aria-disabled", "true");
  await page.getByTestId("reject-reason").fill("x");
  await expect(confirm).not.toHaveAttribute("aria-disabled", "true");
  await confirm.click();
  await expect(dialog).toContainText("Escribe al menos 3 caracteres.");
  expect(body).toBeNull();
  await page.getByTestId("reject-reason").fill("El monto no coincide con el depósito");
  await confirm.click();
  await expect.poll(() => body).toEqual({ approve: false, reason: "El monto no coincide con el depósito" });
  await expect(page.getByText("Pago rechazado. El condómino verá el motivo.")).toBeVisible();
  await expect(dialog).toHaveCount(0);
});

test("S5-03: un 400 del backend al rechazar se muestra en el campo, sin JSON crudo", async ({ page }) => {
  await open(page, {
    "POST /billing/payments/*/reconcile": { status: 400, body: { message: "El motivo de rechazo no puede incluir enlaces", status: 400 } },
  }, "&tab=reconciliation");
  await page.getByTestId("billing-reject-pp1").click();
  await page.getByTestId("reject-reason").fill("ver www.ejemplo.test");
  await page.getByTestId("reject-confirm").click();
  await expect(page.getByTestId("reject-dialog")).toContainText("El motivo de rechazo no puede incluir enlaces");
  await expect(page.getByTestId("reject-dialog")).not.toContainText("{");
});

test("S5-03: confirmar un pago concilia (approve=true) y muestra Toast", async ({ page }) => {
  let body: any = null;
  await open(page, {
    "POST /billing/payments/*/reconcile": async (route: Route) => {
      body = route.request().postDataJSON();
      await route.fulfill({ json: { ...pendingPayments[0], reconciliationStatus: "RECONCILED" } });
    },
  }, "&tab=reconciliation");
  await page.getByTestId("billing-confirm-pp1").click();
  await expect.poll(() => body).toEqual({ approve: true });
  await expect(page.getByText("Pago conciliado.")).toBeVisible();
});

test("S5-03 (ARQ-37): a 390 px no hay desborde horizontal en ninguna pestaña; DoD visual en conciliación", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "criterio móvil");
  await open(page, {}, "&tab=reconciliation");
  for (const t of ["reconciliation", "charges", "schedule"]) {
    await page.getByTestId(`billing-tab-${t}`).click();
    await expect(page.getByTestId(`billing-tab-${t}`)).toHaveAttribute("aria-selected", "true");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `desborde en ${t}`).toBeLessThanOrEqual(0);
    // S5-REV-01: la pestaña activa se ve completa (no recortada) dentro de 390 px.
    const tab = page.getByTestId(`billing-tab-${t}`);
    const box = await tab.boundingBox();
    expect(box, `caja de ${t}`).not.toBeNull();
    expect(box!.x, `pestaña ${t} empieza dentro`).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width, `pestaña ${t} termina dentro`).toBeLessThanOrEqual(390 + 1);
    const clipped = await tab.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(clipped, `texto de ${t} recortado`).toBe(false);
  }
  await page.getByTestId("billing-tab-reconciliation").click();
  await assertDodVisual(page);
});

test("S5-03 (D-6): sin pagos por conciliar → 'No hay pagos por conciliar'; error de cargos → ErrorState", async ({ page }) => {
  await open(page, {
    "GET /billing/payments": { body: { content: [], totalElements: 0 } },
    "GET /billing/charges": { status: 500, body: { message: "boom" } },
  });
  await expect(page.getByTestId("billing-charges")).toContainText("No pudimos cargar los cargos.");
  await expect(page.locator("body")).not.toContainText("boom");
  await page.getByTestId("billing-tab-reconciliation").click();
  await expect(page.getByTestId("billing-reconciliation-empty")).toContainText("No hay pagos por conciliar");
});

test("S10-04 (ARQ-51): 403 en Cobranza → 'No tienes acceso a este condominio.' sin Reintentar", async ({ page }) => {
  await open(page, {
    "GET /billing/boards/*/schedules": { status: 403, body: {} },
    "GET /billing/charges": { status: 403, body: {} },
    "GET /billing/payments": { status: 403, body: {} },
  });
  await expect(page.getByTestId("admin-board-forbidden")).toContainText("No tienes acceso a este condominio.");
  await expect(page.getByRole("button", { name: "Reintentar" })).toHaveCount(0);
});

/* ---------- S11-07 (ARQ-71): pagos registrados (conciliados y rechazados) con su comprobante ---------- */
const RECEIPT = `orgs/${d.ORG}/boards/${d.BOARD}/payment-receipt/rc1.pdf`;
const reconciled = Array.from({ length: 20 }, (_, i) => ({
  id: `rp${i}`, unitId: d.UNIT, amount: "1800.00", method: "TRANSFER", reconciliationStatus: "RECONCILED",
  createdAt: "2026-12-05T17:00:00Z", reconciledAt: "2026-12-06T17:00:00Z", chargeIds: ["ch2"], receiptFileId: i === 0 ? RECEIPT : null,
}));
const extraReconciled = { ...reconciled[1], id: "rp20" };
const rejected = [{ id: "rj1", unitId: d.UNIT, amount: "900.00", method: "CASH", reconciliationStatus: "REJECTED", createdAt: "2026-12-07T17:00:00Z",
  reconciledAt: "2026-12-08T17:00:00Z", rejectionReason: "El monto no coincide", receiptFileId: RECEIPT }];

/** GET /billing/payments según el estado pedido (PENDING / RECONCILED paginado / REJECTED); registra las consultas. */
function paymentsByStatus(seen: URLSearchParams[]) {
  return async (route: Route) => {
    const q = new URL(route.request().url()).searchParams;
    seen.push(q);
    const st = q.get("reconciliationStatus");
    if (st === "PENDING") return route.fulfill({ json: { content: pendingPayments, totalElements: pendingPayments.length, totalPages: 1 } });
    if (st === "REJECTED") return route.fulfill({ json: { content: rejected, totalElements: 1, totalPages: 1 } });
    const pageNo = Number(q.get("page") ?? 0);
    return route.fulfill({ json: { content: pageNo === 0 ? reconciled : [extraReconciled], totalElements: 21, totalPages: 2 } });
  };
}

async function watchOpen(page: Page) {
  await page.addInitScript(() => { (window as any).__opened = []; window.open = ((u: string) => { (window as any).__opened.push(String(u)); return null; }) as any; });
}

for (const role of ["ADMINISTRADOR", "SUPERVISOR"] as const) {
  test(`S11-07 (ARQ-71): ${role} — 'Pagos registrados' con filtro, paginado y 'Ver comprobante' de un pago conciliado y de uno rechazado`, async ({ page }) => {
    const seen: URLSearchParams[] = [];
    const files: { path: string; auth?: string }[] = [];
    await watchOpen(page);
    await fixClock(page);
    await login(page, role);
    await mockApi(page, billingApi({
      "/auth/me": { body: d.me(role) },
      "GET /billing/payments": paymentsByStatus(seen),
      "GET /files/orgs/*/boards/*/payment-receipt/*": async (route: Route) => {
        files.push({ path: new URL(route.request().url()).pathname, auth: route.request().headers()["authorization"] });
        await route.fulfill({ status: 200, contentType: "application/pdf", body: "%PDF-1.4\n" });
      },
    }));
    await page.goto(url + "&tab=registered");
    await expect(page.getByTestId("billing-tab-registered")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("billing-registered-rp0")).toContainText("Confirmado");
    const q = seen.find((s) => s.get("reconciliationStatus") === "RECONCILED")!;
    expect(q.get("boardId")).toBe(d.BOARD);
    expect(q.get("page")).toBe("0");
    expect(q.get("size")).toBe("20");
    await expect(page.getByTestId("billing-registered-count")).toHaveText("Mostrando 20 de 21");
    await expect(page.getByTestId("billing-registered-rp1")).toContainText("Sin comprobante");
    // comprobante de un pago conciliado: misma descarga autenticada de siempre
    await page.getByTestId("billing-registered-receipt-rp0").click();
    await expect.poll(() => files.length).toBe(1);
    expect(files[0].auth).toMatch(/^Bearer /);
    await expect.poll(() => page.evaluate(() => (window as any).__opened.length)).toBe(1);
    // paginado
    await page.getByTestId("billing-registered-more").click();
    await expect(page.getByTestId("billing-registered-rp20")).toBeVisible();
    await expect(page.getByTestId("billing-registered-count")).toHaveText("Mostrando 21 de 21");
    await expect(page.getByTestId("billing-registered-more")).toHaveCount(0);
    // rechazados: motivo y comprobante
    await page.getByTestId("billing-registered-filter-REJECTED").click();
    await expect(page.getByTestId("billing-registered-filter-REJECTED")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("billing-registered-rj1")).toContainText("Rechazado");
    await expect(page.getByTestId("billing-registered-rj1")).toContainText("Motivo: El monto no coincide");
    await page.getByTestId("billing-registered-receipt-rj1").click();
    await expect.poll(() => files.length).toBe(2);
    await assertDodVisual(page);
    if ((page.viewportSize()?.width ?? 1366) < 768) {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    }
  });
}

test("S11-07 (ARQ-71): supervisor de otro condominio → 403 en la lista, 'No tienes acceso' sin datos", async ({ page }) => {
  await fixClock(page);
  await login(page, "SUPERVISOR");
  await mockApi(page, billingApi({
    "/auth/me": { body: d.me("SUPERVISOR") },
    "GET /billing/boards/*/schedules": { status: 403, body: {} },
    "GET /billing/charges": { status: 403, body: {} },
    "GET /billing/payments": { status: 403, body: {} },
  }));
  await page.goto(url + "&tab=registered");
  await expect(page.getByTestId("admin-board-forbidden")).toContainText("No tienes acceso a este condominio.");
  await expect(page.getByTestId("billing-registered")).toHaveCount(0);
});
