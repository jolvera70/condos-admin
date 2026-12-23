// S7-02 / S7-03: flujo de tareas con la API simulada (criterios visuales §D7.9 de sprint-7.md).
// Reloj: 15 dic 2026 18:00 CDMX. Capturas "después" con CAPTURE_DIR=<carpeta> (ver Resultado Dev del sprint).
import { expect, test, type Page, type Route } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";

const TASK_ENUMS = /\b(OPEN|IN_PROGRESS|IN PROGRESS|DONE|CANCELED|ARCHIVED)\b/;

async function noInternals(page: Page) {
  const text = await page.locator("body").innerText();
  expect(text, "enums de tarea visibles").not.toMatch(TASK_ENUMS);
  expect(text, "la palabra board").not.toMatch(/\bboard\b/i);
  expect(text, "ids de 24 hex").not.toMatch(/\b[0-9a-f]{24}\b/);
  expect(text, "formato yyyy").not.toMatch(/yyyy/i);
  expect(text, "fechas ISO").not.toMatch(/\b\d{4}-\d{2}-\d{2}\b/);
  expect(text, "horas con segundos").not.toMatch(/\d{1,2}:\d{2}:\d{2}/);
}

async function capture(page: Page, name: string, project: string) {
  const dir = process.env.CAPTURE_DIR;
  if (!dir) return;
  await page.screenshot({ path: `${dir}/despues-${name}-${project === "mobile" ? "movil" : "desktop"}.png`, fullPage: true });
}

const file = (route: Route) => route.fulfill({ status: 200, contentType: "image/png", body: d.PNG_1PX });
const json = (body: unknown, status = 200) => (route: Route) => route.fulfill({ status, json: body });

function taskById(over: Record<string, unknown> = {}) {
  return (route: Route) => {
    const id = new URL(route.request().url()).pathname.split("/").pop()!;
    const t = d.tasks.find((x) => x.id === id);
    return t ? route.fulfill({ json: { ...t, ...((over[id] as object) ?? {}) } }) : route.fulfill({ status: 404, json: {} });
  };
}

function tasksApi(role: d.Role, over: ApiMap = {}): ApiMap {
  return {
    "/auth/me": { body: d.me(role, role === "OPERATIVO" ? "Luis Pérez" : "Ana López") },
    "/user/users": { body: d.people },
    "/board/boards": { body: { content: d.boards } },
    "GET /board/boards/*/tasks": { body: { content: d.tasks } },
    "GET /board/tasks": { body: { content: d.tasks.filter((t) => t.assigneeId === d.LUIS) } },
    "GET /board/tasks/*": taskById(),
    "GET /board/*/tasks/t3/attachments": { body: d.evidenceT3 },
    "GET /board/*/tasks/*/attachments": { body: [] },
    "GET /board/*/tasks/t3/comments": { body: d.commentsT3 },
    "GET /board/*/tasks/*/comments": { body: [] },
    "GET /board/*/tasks/*/events": { body: [] }, // S8-01: bitácora de evidencia
    "GET /files/orgs/*/task-attachment/*": file,
    ...over,
  };
}

const ADMIN_URL = `/board-tasks?boardId=${d.BOARD}&orgId=${d.ORG}&boardName=Torres%20del%20Sol`;

async function openAdmin(page: Page, over: ApiMap = {}, query = "") {
  await fixClock(page);
  await login(page, "ADMINISTRADOR");
  const api = await mockApi(page, tasksApi("ADMINISTRADOR", over));
  await page.goto(ADMIN_URL + query);
  return api;
}

async function openMine(page: Page, over: ApiMap = {}, query = "") {
  await fixClock(page);
  await login(page, "OPERATIVO");
  const api = await mockApi(page, tasksApi("OPERATIVO", over));
  await page.goto(`/tasks${query}`);
  return api;
}

/* ============================== administrador ============================== */

test("S7-02 (visual 1-4): lista del condominio con KPIs, pestañas y fechas en español; DoD visual", async ({ page }, info) => {
  await openAdmin(page);
  await expect(page.getByTestId("board-tasks")).toBeVisible();
  await expect(page.getByText("Torres del Sol · Registro del trabajo en el condominio")).toBeVisible();
  await expect(page.getByTestId("kpi-open")).toContainText("2");
  await expect(page.getByTestId("kpi-in-progress")).toContainText("1");
  await expect(page.getByTestId("kpi-overdue")).toContainText("1");
  await expect(page.getByTestId("kpi-overdue")).toContainText("Requieren atención");
  await expect(page.getByTestId("kpi-done-month")).toContainText("Terminadas en diciembre");
  await expect(page.getByTestId("kpi-done-month")).toContainText("1");

  const tabs = page.getByTestId("task-tabs");
  await expect(tabs).toContainText("Activas (3)");
  await expect(tabs).toContainText("Canceladas (1)");
  const list = info.project.name === "mobile" ? page.locator("[data-testid^='task-card-']") : page.locator("[data-testid^='task-table-row-']");
  await expect(list).toHaveCount(3);
  const body = page.locator("body");
  await expect(body).toContainText("Vencida · venció hace 3 días");
  await expect(body).toContainText("Vence hoy");
  await expect(body).toContainText("Sin asignar");
  await expect(body).toContainText("Sin fecha límite");
  await expect(body).not.toContainText("Podar el área verde norte"); // cancelada: fuera de Activas
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "admin-board-tasks", info.project.name);

  await page.getByTestId("task-tab-canceled").click();
  await expect(list).toHaveCount(1);
  await expect(body).toContainText("Podar el área verde norte");
  await page.getByTestId("kpi-overdue").click();
  await expect(list).toHaveCount(1);
});

test("S7-02 (visual 5): crear tarea manda dueDate AAAA-MM-DD, Toast y sin /notify", async ({ page }) => {
  let posted: any = null;
  const api = await openAdmin(page, {
    "POST /board/boards/*/tasks": (route) => { posted = route.request().postDataJSON(); return route.fulfill({ status: 201, json: { id: "t9", ...posted, status: "OPEN" } }); },
  });
  await page.getByTestId("task-new").click();
  const form = page.getByTestId("task-form");
  await expect(form).toBeVisible();
  await expect(page.getByTestId("task-form-submit")).toBeDisabled();
  await page.waitForTimeout(500); // fin del fade del Dialog antes de medir contraste
  await assertDodVisual(page);
  await page.getByTestId("task-form-title").fill("Podar jardín");
  await page.getByTestId("task-form-assignee").selectOption(d.LUIS);
  await page.getByTestId("task-form-due").fill("2026-12-20");
  await page.getByTestId("task-form-submit").click();
  await expect(page.getByTestId("toast")).toContainText("Tarea creada");
  expect(posted).toMatchObject({ title: "Podar jardín", assigneeId: d.LUIS, dueDate: "2026-12-20" });
  expect(api.log.filter((r) => r.path.startsWith("/notify"))).toEqual([]);
});

test("S7-02 (visual 6 y 10): detalle de una terminada con antes/después, PDF, visor y comentario sin authorId", async ({ page }, info) => {
  let comment: any = null;
  await openAdmin(page, {
    "POST /board/*/tasks/t3/comments": (route) => {
      comment = route.request().postDataJSON();
      return route.fulfill({ json: { id: "c9", taskId: "t3", authorId: "u-administrador", text: comment.text, createdAt: Date.parse("2026-12-16T00:00:00Z") } });
    },
  }, "&taskId=t3");
  await expect(page.getByTestId("task-detail")).toBeVisible();
  await expect(page.getByTestId("task-before-after")).toBeVisible();
  await expect(page.getByTestId("task-before-after")).toContainText("Antes");
  await expect(page.getByTestId("task-before-after")).toContainText("Después");
  await expect(page.getByTestId("evidence-group-other")).toContainText("PDF");
  await expect(page.getByTestId("task-summary")).toContainText("Luis Pérez");
  await expect(page.getByTestId("task-reopen")).toBeVisible();
  await expect(page.getByTestId("task-timeline")).toContainText("Ana López");
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "admin-task-detail", info.project.name);

  await page.getByTestId("evidence-item-a1").click();
  await expect(page.getByTestId("evidence-viewer")).toBeVisible();
  await expect(page.getByTestId("evidence-viewer-caption")).toContainText("Antes · Luis Pérez · 14 dic 2026");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("evidence-viewer")).toHaveCount(0);

  await page.getByTestId("task-comment").fill("Revisado en sitio");
  await page.getByTestId("task-comment-submit").click();
  await expect(page.getByTestId("toast")).toContainText("Comentario agregado");
  expect(comment).toEqual({ text: "Revisado en sitio" });
  await expect(page.getByTestId("task-timeline")).toContainText("Ana López"); // el autor sale del servidor
});

test("S7-02: cancelar y reabrir piden confirmación y usan PATCH de estado", async ({ page }) => {
  const sent: string[] = [];
  await openAdmin(page, {
    "PATCH /board/tasks/*/status": (route) => { const b = route.request().postDataJSON(); sent.push(b.status); return route.fulfill({ json: { ...d.tasks[0], status: b.status } }); },
  }, "&taskId=t1");
  await page.getByTestId("task-cancel").click();
  await expect(page.getByText("¿Cancelar esta tarea?")).toBeVisible();
  await page.getByTestId("task-confirm-cancel").click();
  await expect(page.getByTestId("toast")).toContainText("Tarea cancelada");
  await expect(page.getByTestId("task-reopen")).toBeVisible();
  await page.getByTestId("task-reopen").click();
  await page.getByTestId("task-confirm-reopen").click();
  await expect(page.getByTestId("toast").last()).toContainText("Tarea reabierta");
  expect(sent).toEqual(["CANCELED", "OPEN"]);
});

test("S7-02 (visual 11): D-6 de la lista: error con Reintentar, vacío y detalle con evidencia en 500", async ({ page }) => {
  let fail = true;
  await openAdmin(page, {
    "GET /board/boards/*/tasks": (route) => (fail ? json({}, 500)(route) : json({ content: d.tasks })(route)),
  });
  await expect(page.getByTestId("task-list-error")).toBeVisible();
  fail = false;
  await page.getByTestId("task-list-error").getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByTestId("kpi-open")).toContainText("2");

  await page.unrouteAll();
  await mockApi(page, tasksApi("ADMINISTRADOR", { "GET /board/boards/*/tasks": { body: { content: [] } } }));
  await page.goto(ADMIN_URL);
  await expect(page.getByTestId("task-empty")).toBeVisible();

  await page.unrouteAll();
  await mockApi(page, tasksApi("ADMINISTRADOR", { "GET /board/*/tasks/t3/attachments": { status: 500, body: {} } }));
  await page.goto(ADMIN_URL + "&taskId=t3");
  await expect(page.getByTestId("task-evidence-error")).toBeVisible();
  await expect(page.getByTestId("task-summary")).toBeVisible();
  await expect(page.getByTestId("task-timeline")).toBeVisible();
});

/* ============================== operativo ============================== */

test("S7-03 (visual 7 y 9): Mis tareas dentro del AppShell, secciones y sin N+1", async ({ page }, info) => {
  const api = await openMine(page);
  await expect(page.getByTestId("my-tasks")).toBeVisible();
  await expect(page.getByTestId("my-tasks-overdue")).toContainText("Tienes 1 tarea vencida.");
  const sections = page.locator("[data-testid^='my-tasks-section-']");
  await expect(sections.first()).toContainText("Vencidas");
  await expect(sections.nth(1)).toContainText("Para hoy");
  await expect(page.getByTestId("my-task-card-t1")).toContainText("Torres del Sol");
  await expect(page.getByTestId("my-tasks-tabs")).toContainText("Por hacer (2)");
  await noInternals(page);
  await assertDodVisual(page);
  if (info.project.name === "desktop") {
    await expect(page.getByTestId("nav-item-tasks")).toHaveAttribute("aria-current", "page");
  } else {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
  await capture(page, "operativo-mis-tareas", info.project.name);
  expect(api.log.filter((r) => /\/(attachments|comments)$/.test(r.path))).toEqual([]);

  await page.getByTestId("my-task-card-t1").click();
  await expect(page.getByTestId("task-detail")).toBeVisible();
  await expect(page.getByTestId("task-evidence")).toBeVisible();
  await expect.poll(() => api.log.filter((r) => r.path.endsWith("/attachments")).length).toBe(1);
  await expect.poll(() => api.log.filter((r) => r.path.endsWith("/comments")).length).toBe(1);
});

test("S7-03 (visual 7 y 8): Iniciar → Terminar; sin foto del después pide confirmación", async ({ page }, info) => {
  const sent: { path: string; status: string }[] = [];
  await openMine(page, {
    "PATCH /board/tasks/*/status": (route) => {
      const b = route.request().postDataJSON();
      const path = new URL(route.request().url()).pathname.replace(/^.*\/condos\/api/, "");
      sent.push({ path, status: b.status });
      return route.fulfill({ json: { ...d.tasks[0], status: b.status } });
    },
  }, "?taskId=t1");
  const primary = page.getByTestId("task-primary-action");
  await expect(primary).toBeVisible();
  await expect(primary).toContainText("Iniciar tarea");
  const box = await primary.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(box!.y + box!.height).toBeLessThanOrEqual(844); // visible sin hacer scroll
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "operativo-task-detail", info.project.name);

  await primary.click();
  await expect(page.getByTestId("toast")).toContainText("Tarea iniciada. Toma una foto del antes.");
  expect(sent).toEqual([{ path: "/board/tasks/t1/status", status: "IN_PROGRESS" }]);
  await expect(primary).toContainText("Terminar tarea");
  await primary.click();
  await expect(page.getByText("¿Terminar sin foto del después?")).toBeVisible();
  await page.getByTestId("task-finish-without-photo").click();
  await expect(page.getByTestId("toast").last()).toContainText("Tarea terminada");
  expect(sent.map((s) => s.status)).toEqual(["IN_PROGRESS", "DONE"]);
});

test("S7-03: subir foto del antes valida tipo y usa la subida existente con phase BEFORE", async ({ page }) => {
  let complete: any = null;
  await openMine(page, {
    "POST /files": { status: 201, body: { key: `orgs/${d.ORG}/task-attachment/n1.png`, fileName: "antes.png", contentType: "image/png", size: 68 } },
    "POST /board/*/tasks/t1/attachments/complete": (route) => {
      complete = route.request().postDataJSON();
      return route.fulfill({ json: { id: "n1", key: complete.key, contentType: "image/png", size: 68, phase: complete.phase, createdBy: d.LUIS, createdAt: "2026-12-16T00:00:00Z" } });
    },
  }, "?taskId=t1");
  await expect(page.getByTestId("evidence-group-before")).toContainText("Sin fotos del antes todavía.");
  await page.getByTestId("evidence-input-other").setInputFiles({ name: "nota.txt", mimeType: "text/plain", buffer: Buffer.from("hola") });
  await expect(page.getByTestId("toast")).toContainText("Ese tipo de archivo no se acepta.");
  await page.getByTestId("evidence-input-before").setInputFiles({ name: "antes.png", mimeType: "image/png", buffer: d.PNG_1PX });
  await expect(page.getByTestId("toast").last()).toContainText("Evidencia agregada");
  expect(complete).toMatchObject({ key: `orgs/${d.ORG}/task-attachment/n1.png`, phase: "BEFORE" });
  await expect(page.getByTestId("evidence-item-n1")).toBeVisible();
});

test("S7-03 (D-6): error con Reintentar y vacío", async ({ page }) => {
  let fail = true;
  await openMine(page, { "GET /board/tasks": (route) => (fail ? json({}, 500)(route) : json({ content: [] })(route)) });
  await expect(page.getByTestId("my-tasks-error")).toBeVisible();
  fail = false;
  await page.getByTestId("my-tasks-error").getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByTestId("my-tasks-empty")).toBeVisible();
});

test("S10-04 (ARQ-51): 403 en Tareas del condominio → 'No tienes acceso a este condominio.' sin Reintentar", async ({ page }) => {
  await openAdmin(page, { "GET /board/boards/*/tasks": { status: 403, body: {} } });
  await expect(page.getByTestId("admin-board-forbidden")).toContainText("No tienes acceso a este condominio.");
  await expect(page.getByRole("button", { name: "Reintentar" })).toHaveCount(0);
  await expect(page.getByTestId("task-list-error")).toHaveCount(0);
});
