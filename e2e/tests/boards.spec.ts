// UI-CONDOMINIOS (condominios-ui.md §A7): pantalla Condominios con la API simulada. Reloj 18 dic 2026 10:42 CDMX.
// Torres del Sol (Ana López, 40 u, 72.5 %, 3 pagos, 5 abiertas / 2 vencidas), Arboledas (sin supervisor, 20 u, 95 %,
// 1 abierta) y Los Pinos (archivado). Capturas "después" con CAPTURE_DIR=<carpeta>.
import { expect, test, type Page, type Route } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";

const T = d.BOARD;
const A = d.BOARD2;
const P = "000000000000000000000b03";

const boardList = [
  { id: T, orgId: d.ORG, name: "Torres del Sol", status: "ACTIVE", supervisorUserId: "u-supervisor", supervisorName: "Ana López", description: "Torres A y B" },
  { id: A, orgId: d.ORG, name: "Arboledas", status: "ACTIVE" },
  { id: P, orgId: d.ORG, name: "Los Pinos", status: "ARCHIVED" },
];
const work = {
  open: 6, inProgress: 0, overdue: 2, doneInPeriod: 0,
  byBoard: [
    { boardId: T, boardName: "Torres del Sol", open: 5, inProgress: 0, overdue: 2, doneInPeriod: 0 },
    { boardId: A, boardName: "Arboledas", open: 1, inProgress: 0, overdue: 0, doneInPeriod: 0 },
  ],
};

function api(over: ApiMap = {}, role: d.Role = "ADMINISTRADOR") {
  const queries: Record<string, string[]> = { boards: [], summary: [], reports: [] };
  const bodies: { method: string; path: string; body: any }[] = [];
  let list = boardList.map((b) => ({ ...b }));
  const map: ApiMap = {
    "/auth/me": { body: d.me(role, "Ana Ruiz") },
    "GET /board/boards": (route: Route) => { queries.boards.push(new URL(route.request().url()).search); return route.fulfill({ json: { content: list } }); },
    "POST /board/boards": (route: Route) => {
      const body = route.request().postDataJSON();
      bodies.push({ method: "POST", path: "/board/boards", body });
      list = [...list, { id: "000000000000000000000b09", orgId: d.ORG, name: body.name, status: "ACTIVE" }];
      return route.fulfill({ json: list.at(-1) });
    },
    "PUT /board/boards/*": (route: Route) => { bodies.push({ method: "PUT", path: new URL(route.request().url()).pathname, body: route.request().postDataJSON() }); return route.fulfill({ json: {} }); },
    "PATCH /board/boards/*/status": (route: Route) => {
      const u = new URL(route.request().url());
      const id = u.pathname.split("/").at(-2);
      bodies.push({ method: "PATCH", path: u.pathname + u.search, body: null });
      list = list.map((b) => (b.id === id ? { ...b, status: u.searchParams.get("status") ?? b.status } : b));
      return route.fulfill({ json: {} });
    },
    "GET /billing/stats/summary": (route: Route) => { queries.summary.push(new URL(route.request().url()).search); return route.fulfill({ json: d.billingSummary() }); },
    "GET /board/reports": (route: Route) => { queries.reports.push(new URL(route.request().url()).search); return route.fulfill({ json: work }); },
    "GET /user/users": { body: [{ id: "u-supervisor", fullName: "Ana López", email: "ana@example.test" }, { id: "u-sup2", fullName: "Jorge Díaz", email: "jorge@example.test" }] },
    ...over,
  };
  return { map, queries, bodies };
}

async function open(page: Page, map: ApiMap, role: d.Role = "ADMINISTRADOR", url = "/boards") {
  await fixClock(page, "2026-12-18T16:42:00Z");
  await login(page, role);
  const res = await mockApi(page, map);
  await page.goto(url);
  return res;
}

async function noInternals(page: Page) {
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/\b[0-9a-f]{24}\b/);
  expect(text).not.toMatch(/\b(ACTIVE|ARCHIVED)\b/);
  expect(text).not.toMatch(/ID:/);
  expect(text).not.toMatch(/colonia/i);
  expect(text).not.toMatch(/\bboards?\b/i);
  expect(text).not.toMatch(/Mi organización|Recargar|Solo activos|tableros/);
  expect(text.replace(/[\u00A9\u00AE\u2122]/g, "")).not.toMatch(/\p{Extended_Pictographic}/u);
}

const mobile = (page: Page) => (page.viewportSize()?.width ?? 1366) < 768;
const count = (log: { path: string; method: string }[], path: string, method = "GET") => log.filter((r) => r.path === path && r.method === method).length;

/** Espera el fin de las transiciones de los modales (RN-web marca el activo con role=dialog) y del fade. */
async function settled(page: Page) {
  await expect(page.locator("[aria-modal]:not([role])")).toHaveCount(0);
  await page.waitForTimeout(400);
}

/** Abre el menú de un condominio: botón "Abrir" en escritorio, la fila en móvil. */
async function openBoardMenu(page: Page, id: string) {
  await page.getByTestId(mobile(page) ? `boards-table-row-${id}` : `board-menu-${id}`).click();
  await expect(page.getByTestId("board-menu-sheet")).toBeVisible();
  await settled(page);
}

/** Textos de los ítems del menú (sin el glifo del ícono). */
const menuTexts = (page: Page) => page.getByTestId("board-menu-sheet").getByRole("menuitem")
  .evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText.replace(/[\uE000-\uF8FF]/g, "").trim()));

async function capture(page: Page, name: string, project: string) {
  const dir = process.env.CAPTURE_DIR;
  if (!dir) return;
  await page.screenshot({ path: `${dir}/despues-${name}-${project === "mobile" ? "movil" : "desktop"}.png`, fullPage: true });
}

test("UI-CONDOMINIOS (1, 2, 3, 11, 12): lista con supervisor, unidades, cobranza y tareas; 3 peticiones; sin internos", async ({ page }, info) => {
  const a = api();
  const res = await open(page, a.map);
  await expect(page.getByTestId("boards-tab-active")).toContainText("Activos (2)");
  await expect(page.getByTestId("boards-tab-archived")).toContainText("Archivados (1)");
  await expect(page.getByText("2 condominios activos · cobranza de diciembre 2026")).toBeVisible();
  await expect(page).toHaveTitle("Condominios · condomina");

  const rowT = page.getByTestId(`boards-table-row-${T}`);
  const rowA = page.getByTestId(`boards-table-row-${A}`);
  if (!mobile(page)) {
    await expect(rowT).toContainText("Ana López");
    await expect(rowT).toContainText("40");
    await expect(rowT).toContainText("73 %");
    await expect(rowT.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "73");
    await expect(rowT).toContainText("3 pagos por revisar");
    await expect(rowT).toContainText("5 abiertas");
    await expect(rowT).toContainText("2 vencidas");
    await expect(rowA).toContainText("Sin asignar");
    await expect(rowA).toContainText("95 %");
    await expect(rowA).toContainText("Sin vencidas");
    await expect(page.getByTestId("boards-table-header-collection")).toHaveText("Cobranza de diciembre");
  } else {
    await expect(rowT).toContainText("Ana López · 40 unidades");
    await expect(rowT).toContainText("73 %");
    await expect(rowT).toContainText("2 vencidas");
    await expect(rowA).toContainText("Sin supervisor · 20 unidades");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const create = (await page.getByTestId("boards-create-toggle").boundingBox())!;
    expect(create.width).toBeGreaterThanOrEqual(43.5);
    await expect(page.getByTestId("boards-create-toggle")).toHaveAttribute("aria-label", "Nuevo condominio");
  }
  await expect(page.getByTestId(`boards-table-row-${P}`)).toHaveCount(0);

  // Exactamente 1 petición por fuente; 0 a /tenant y a /user/users.
  expect(a.queries.boards).toHaveLength(1);
  expect(a.queries.boards[0]).toContain("includeArchived=true");
  expect(a.queries.summary).toEqual([`?orgId=${d.ORG}&period=2026-12`]);
  expect(a.queries.reports).toEqual([`?orgId=${d.ORG}&from=2026-12-01&to=2026-12-18`]);
  expect(res.log.filter((l) => l.path.startsWith("/tenant") || l.path.startsWith("/user/users"))).toEqual([]);
  await expect(page.getByRole("button", { name: "Eliminar" })).toHaveCount(0);

  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "condominios", info.project.name);

  // Pestañas, búsqueda y orden: 0 peticiones.
  const before = res.log.length;
  await page.getByTestId("boards-tab-archived").click();
  await expect(page.getByTestId(`boards-table-row-${P}`)).toBeVisible();
  await expect(page.getByTestId(`boards-table-row-${P}`)).toContainText("Archivado");
  await page.getByTestId("boards-tab-active").click();
  await page.getByTestId("boards-search").fill("ana");
  await expect(page.getByTestId(`boards-table-row-${A}`)).toHaveCount(0);
  await expect(page.getByTestId(`boards-table-row-${T}`)).toBeVisible();
  await page.getByTestId("boards-search").fill("");
  await page.getByTestId("boards-sort").selectOption("overdue");
  await expect(page.getByTestId(`boards-table-row-${A}`)).toBeVisible();
  expect(res.log.length).toBe(before);

  // Menú (escritorio: anclado; móvil: hoja inferior)
  await openBoardMenu(page, T);
  await noInternals(page);
  await assertDodVisual(page);
  if (mobile(page)) {
    const box = (await page.getByTestId("board-menu-sheet").boundingBox())!;
    expect(box.y + box.height).toBeGreaterThan(830);
    expect(box.width).toBeGreaterThan(380);
  }
  await capture(page, "condominios-menu", info.project.name);
});

test("UI-CONDOMINIOS (4): ordenar y buscar (sin acentos), vacío de búsqueda y limpiar", async ({ page }) => {
  const a = api();
  await open(page, a.map);
  const rows = page.getByTestId("boards-table").getByTestId(/^boards-table-row-/);
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Arboledas"); // nombre A–Z
  await page.getByTestId("boards-sort").selectOption("overdue");
  await expect(rows.first()).toContainText("Torres del Sol");
  await expect(page).toHaveURL(/sort=overdue/);
  await page.getByTestId("boards-sort").selectOption("collection");
  await expect(rows.first()).toContainText("Torres del Sol");
  await page.getByTestId("boards-search").fill("ANA LOPEZ");
  await expect(rows).toHaveCount(1);
  await page.getByTestId("boards-search").fill("zzz");
  await expect(page.getByTestId("boards-empty-search")).toContainText("Ningún condominio coincide con “zzz”.");
  await page.getByRole("button", { name: "Limpiar búsqueda" }).click();
  await expect(rows).toHaveCount(2);
});

test("UI-CONDOMINIOS (5) / S11-06: menú del ADMINISTRADOR con 11 opciones, 'Reporte de trabajo' con el mes a hoy y 'Reporte financiero' del mes", async ({ page }) => {
  const a = api({ "GET /board/boards/*/work-report": { body: {} } });
  await open(page, a.map);
  await openBoardMenu(page, T);
  expect(await menuTexts(page)).toEqual(["Tareas", "Cuotas y pagos", "Reporte de trabajo", "Reporte financiero", "Unidades", "Egresos", "Comunicados",
    "Áreas comunes", "Datos de pago", "Editar", "Archivar"]);
  await expect(page.getByTestId(`board-activate-${T}`)).toHaveCount(0);
  await page.getByTestId(`board-go-report-${T}`).click();
  await expect(page).toHaveURL(/\/board-report\?/);
  const url = new URL(page.url());
  expect(url.searchParams.get("from")).toBe("2026-12-01");
  expect(url.searchParams.get("to")).toBe("2026-12-18");
  expect(url.searchParams.get("boardName")).toBe("Torres del Sol");
  expect(url.searchParams.get("boardId")).toBe(T);
  // S11-06: "Reporte financiero" abre la pantalla del condominio con el mes actual (CDMX).
  await page.goto("/boards");
  await openBoardMenu(page, T);
  await page.getByTestId(`board-go-finance-report-${T}`).click();
  await expect(page).toHaveURL(/\/board-finance-report\?/);
  const f = new URL(page.url());
  expect(f.searchParams.get("period")).toBe("2026-12");
  expect(f.searchParams.get("boardId")).toBe(T);
  expect(f.searchParams.get("boardName")).toBe("Torres del Sol");
});

test("UI-CONDOMINIOS (6): el SUPERVISOR no crea, no edita, no archiva ni pide supervisores", async ({ page }) => {
  const a = api({ "GET /board/boards": { body: { content: boardList.filter((b) => b.status === "ACTIVE") } } }, "SUPERVISOR");
  const res = await open(page, a.map, "SUPERVISOR");
  await expect(page.getByTestId(`boards-table-row-${T}`)).toBeVisible();
  await expect(page.getByText("Los condominios que supervisas · cobranza de diciembre 2026")).toBeVisible();
  await expect(page.getByTestId("boards-create-toggle")).toHaveCount(0);
  await expect(page.getByTestId("boards-tab-archived")).toHaveCount(0);
  await openBoardMenu(page, T);
  await expect(page.locator('[data-testid^="board-edit-"]')).toHaveCount(0);
  await expect(page.locator('[data-testid^="board-archive-"]')).toHaveCount(0);
  await expect(page.locator('[data-testid^="board-activate-"]')).toHaveCount(0);
  await expect(page.getByTestId(`board-go-payment-info-${T}`)).toBeVisible();
  await assertDodVisual(page);
  expect(res.log.filter((l) => l.path.startsWith("/user/users"))).toEqual([]);
  expect(res.log.filter((l) => l.path.startsWith("/board/boards") && l.method !== "GET")).toEqual([]);
});

test("UI-CONDOMINIOS (7): crear valida el nombre, hace 1 POST limpio y solo recarga la lista", async ({ page }, info) => {
  const a = api();
  const res = await open(page, a.map);
  await expect(page.getByTestId(`boards-table-row-${T}`)).toBeVisible();
  expect(count(res.log, "/user/users")).toBe(0);
  await page.getByTestId("boards-create-toggle").click();
  await expect(page.getByTestId("board-form")).toBeVisible();
  await expect(page.getByTestId("board-create-supervisor")).toBeVisible();
  await expect.poll(() => count(res.log, "/user/users")).toBe(1);
  await expect(page.getByTestId("board-form-submit")).toBeDisabled();
  await page.getByTestId("board-form-name").fill("to");
  await page.getByTestId("board-form-name").blur();
  await expect(page.getByTestId("board-form")).toContainText("Usa al menos 3 caracteres.");
  await page.getByTestId("board-form-name").fill("torres del sol");
  await expect(page.getByTestId("board-form")).toContainText("Ya tienes un condominio con este nombre.");
  await expect(page.getByTestId("board-form-submit")).toBeDisabled();
  await page.getByTestId("board-form-name").fill("  Los  Álamos ");
  await page.getByTestId("board-form-description").fill("Torres A y B, 40 departamentos");
  await page.getByTestId("board-create-supervisor").selectOption("u-sup2");
  await settled(page);
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "condominios-form", info.project.name);
  const before = { boards: a.queries.boards.length, summary: a.queries.summary.length, reports: a.queries.reports.length };
  await page.getByTestId("board-form-submit").click();
  await expect(page.getByTestId("toast")).toContainText("Condominio creado");
  await expect(page.getByTestId("board-form")).toHaveCount(0);
  const posts = a.bodies.filter((b) => b.method === "POST");
  expect(posts).toHaveLength(1);
  expect(posts[0].body).toEqual({ orgId: d.ORG, name: "Los Álamos", description: "Torres A y B, 40 departamentos", supervisorUserId: "u-sup2", supervisorName: "Jorge Díaz" });
  await expect.poll(() => a.queries.boards.length).toBe(before.boards + 1);
  expect(a.queries.summary.length).toBe(before.summary);
  expect(a.queries.reports.length).toBe(before.reports);
  await expect(page.getByTestId("boards-tab-active")).toContainText("Activos (3)");
});

test("UI-CONDOMINIOS (7): si el POST falla, el Dialog sigue abierto con un mensaje humano", async ({ page }) => {
  const a = api({ "POST /board/boards": { status: 500, body: { error: "boom" } } });
  await open(page, a.map);
  await page.getByTestId("boards-create-toggle").click();
  await page.getByTestId("board-form-name").fill("Bosques");
  await page.getByTestId("board-form-submit").click();
  await expect(page.getByTestId("board-form")).toContainText("No pudimos guardar el condominio. Inténtalo de nuevo.");
  await expect(page.getByTestId("board-form")).not.toContainText("boom");
});

test("UI-CONDOMINIOS (8): editar con el supervisor actual; quitarlo manda supervisorUserId vacío", async ({ page }) => {
  const a = api();
  await open(page, a.map);
  await openBoardMenu(page, T);
  await page.getByTestId(`board-edit-${T}`).click();
  await expect(page.getByTestId("board-form")).toContainText("Editar Torres del Sol");
  await expect(page.getByTestId("board-edit-supervisor")).toHaveValue("u-supervisor");
  await expect(page.getByTestId("board-form-submit")).toBeDisabled();
  await page.getByTestId("board-edit-supervisor").selectOption("");
  await page.getByTestId("board-form-submit").click();
  await expect(page.getByTestId("toast")).toContainText("Cambios guardados");
  const puts = a.bodies.filter((b) => b.method === "PUT");
  expect(puts).toHaveLength(1);
  expect(puts[0].path).toBe(`/condos/api/board/boards/${T}`);
  expect(puts[0].body).toMatchObject({ name: "Torres del Sol", supervisorUserId: "", supervisorName: "" });
});

test("UI-CONDOMINIOS (9): archivar pide confirmación, usa PATCH (no DELETE) y la fila pasa a Archivados", async ({ page }) => {
  const a = api();
  const res = await open(page, a.map);
  await openBoardMenu(page, A);
  await page.getByTestId(`board-archive-${A}`).click();
  await expect(page.getByTestId("board-archive-dialog")).toContainText("¿Archivar Arboledas?");
  await settled(page);
  await assertDodVisual(page);
  const before = res.log.length;
  await page.getByTestId("board-archive-cancel").click();
  await expect(page.getByTestId("board-archive-dialog")).toHaveCount(0);
  expect(res.log.length).toBe(before);

  await openBoardMenu(page, A);
  await page.getByTestId(`board-archive-${A}`).click();
  await page.getByTestId("board-archive-confirm").click();
  await expect(page.getByTestId("toast")).toContainText("Condominio archivado");
  expect(a.bodies.filter((b) => b.method === "PATCH").map((b) => b.path)).toEqual([`/condos/api/board/boards/${A}/status?status=ARCHIVED`]);
  expect(res.log.filter((l) => l.method === "DELETE")).toEqual([]);
  await expect(page.getByTestId("boards-tab-archived")).toContainText("Archivados (2)");
  await page.getByTestId("boards-tab-archived").click();
  const row = page.getByTestId(`boards-table-row-${A}`);
  await expect(row).toContainText("Archivado");
  if (!mobile(page)) await expect(row.getByText("—")).toHaveCount(3);

  // Activar: sin confirmación
  await openBoardMenu(page, P);
  expect(await menuTexts(page)).toEqual(["Editar", "Activar"]);
  await page.getByTestId(`board-activate-${P}`).click();
  await expect(page.getByTestId("toast").last()).toContainText("Condominio activado");
});

test("UI-CONDOMINIOS (10): D-6 — error con Reintentar, vacío por rol y cobranza que falla sin tumbar la lista", async ({ page }) => {
  let fail = true;
  const a = api({ "GET /board/boards": (route: Route) => (fail ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: { content: boardList } })) });
  const res = await open(page, a.map);
  await expect(page.getByTestId("boards-error")).toContainText("No pudimos cargar tus condominios.");
  await assertDodVisual(page);
  fail = false;
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByTestId(`boards-table-row-${T}`)).toBeVisible();
  expect(count(res.log, "/board/boards")).toBe(2);
});

test("UI-CONDOMINIOS (10): sin condominios — vacío del ADMINISTRADOR y del SUPERVISOR", async ({ page }) => {
  const a = api({ "GET /board/boards": { body: { content: [] } } });
  await open(page, a.map);
  await expect(page.getByTestId("boards-empty")).toContainText("Aún no tienes condominios");
  await expect(page.getByTestId("boards-empty").getByRole("button", { name: "Nuevo condominio" })).toBeVisible();
  await assertDodVisual(page);
});

test("UI-CONDOMINIOS (10): vacío del SUPERVISOR sin acción", async ({ page }) => {
  const a = api({ "GET /board/boards": { body: { content: [] } } }, "SUPERVISOR");
  await open(page, a.map, "SUPERVISOR");
  await expect(page.getByTestId("boards-empty")).toContainText("Aún no te asignan condominios");
  await expect(page.getByTestId("boards-empty").getByRole("button")).toHaveCount(0);
});

test("UI-CONDOMINIOS (10): la cobranza falla → '—' y aviso; Reintentar pide solo la cobranza; skeletons mientras carga", async ({ page }) => {
  let failSummary = true;
  const a = api({
    "GET /billing/stats/summary": async (route: Route) => {
      if (failSummary) return route.fulfill({ status: 500, json: {} });
      await new Promise((r) => setTimeout(r, 1500));
      return route.fulfill({ json: d.billingSummary() });
    },
  });
  const res = await open(page, a.map);
  await expect(page.getByTestId("boards-partial-error")).toContainText("No pudimos cargar la cobranza.");
  await expect(page.getByTestId(`boards-table-row-${T}`)).toBeVisible();
  if (!mobile(page)) await expect(page.getByTestId(`boards-table-row-${T}`)).toContainText("5 abiertas");
  await expect(page.getByTestId(`boards-table-row-${T}`)).not.toContainText("73 %");
  await assertDodVisual(page);
  failSummary = false;
  const before = { boards: count(res.log, "/board/boards"), reports: count(res.log, "/board/reports"), summary: count(res.log, "/billing/stats/summary") };
  await page.getByTestId("boards-partial-error").getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByTestId(`boards-table-row-${T}`)).toContainText("73 %");
  await expect(page.getByTestId("boards-partial-error")).toHaveCount(0);
  expect(count(res.log, "/billing/stats/summary")).toBe(before.summary + 1);
  expect(count(res.log, "/board/boards")).toBe(before.boards);
  expect(count(res.log, "/board/reports")).toBe(before.reports);
});
