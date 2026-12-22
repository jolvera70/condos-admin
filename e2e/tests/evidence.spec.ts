// S8-01 (§D8.1): quitar, mover y reemplazar evidencia con la API simulada. Luis Pérez (OPERATIVO, autor de la foto
// del antes de t2 y t3) y Ana Ruiz (ADMINISTRADOR). Capturas "después" con CAPTURE_DIR=<carpeta>.
import { expect, test, type Page, type Route } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";

const TASK_ENUMS = /\b(OPEN|IN_PROGRESS|DONE|CANCELED|ARCHIVED|BEFORE|AFTER|EVIDENCE_REMOVED|EVIDENCE_PHASE_CHANGED)\b/;
const KEY = (n: string) => `orgs/${d.ORG}/boards/${d.BOARD}/task-attachment/${n}`;
const MINE = { remove: true, reasonRequired: false, changePhase: true };
const ADMIN = { remove: true, reasonRequired: true, changePhase: false };
const NONE = { remove: false, reasonRequired: false, changePhase: false };

async function noInternals(page: Page) {
  const text = await page.locator("body").innerText();
  expect(text, "enums visibles").not.toMatch(TASK_ENUMS);
  expect(text, "ids de 24 hex").not.toMatch(/\b[0-9a-f]{24}\b/);
}

/** Espera a que terminen las transiciones de los modales (RN-web marca el modal activo con role=dialog). */
async function settled(page: Page) {
  await expect(page.locator("[aria-modal]:not([role])")).toHaveCount(0);
}

async function capture(page: Page, name: string, project: string) {
  const dir = process.env.CAPTURE_DIR;
  if (!dir) return;
  await page.screenshot({ path: `${dir}/despues-${name}-${project === "mobile" ? "movil" : "desktop"}.png`, fullPage: false });
}

const file = (route: Route) => route.fulfill({ status: 200, contentType: "image/png", body: d.PNG_1PX });
const path = (route: Route) => new URL(route.request().url()).pathname.replace(/^.*\/condos\/api/, "");

function taskById(route: Route) {
  const id = path(route).split("/").pop()!;
  const t = d.tasks.find((x) => x.id === id);
  return t ? route.fulfill({ json: t }) : route.fulfill({ status: 404, json: {} });
}

/** Estado mutable de la API simulada: evidencia por tarea y bitácora. */
function world(evidence: Record<string, any[]>, events: Record<string, any[]> = {}) {
  const calls: string[] = [];
  const api: ApiMap = {
    "/user/users": { body: d.people },
    "/board/boards": { body: { content: d.boards } },
    "GET /board/boards/*/tasks": { body: { content: d.tasks } },
    "GET /board/tasks": { body: { content: d.tasks.filter((t) => t.assigneeId === d.LUIS) } },
    "GET /board/tasks/*": taskById,
    "GET /board/*/tasks/*/attachments": (route) => {
      const t = path(route).split("/")[4];
      return route.fulfill({ json: evidence[t] ?? [] });
    },
    "GET /board/*/tasks/*/comments": { body: [] },
    "GET /board/*/tasks/*/events": (route) => route.fulfill({ json: events[path(route).split("/")[4]] ?? [] }),
    "GET /files/orgs/*/boards/*/task-attachment/*": file,
  };
  return { api, calls, evidence, events };
}

async function open(page: Page, role: "OPERATIVO" | "ADMINISTRADOR", api: ApiMap, taskId: string) {
  await fixClock(page, "2026-12-18T16:42:00Z"); // 18 dic 2026 10:42 CDMX
  await login(page, role);
  const res = await mockApi(page, { "/auth/me": { body: d.me(role, role === "OPERATIVO" ? "Luis Pérez" : "Ana Ruiz") }, ...api });
  await page.goto(role === "OPERATIVO" ? `/tasks?taskId=${taskId}` : `/board-tasks?boardId=${d.BOARD}&orgId=${d.ORG}&boardName=Torres%20del%20Sol&taskId=${taskId}`);
  await expect(page.getByTestId("task-detail")).toBeVisible();
  return res;
}

const t2Evidence = () => [
  { id: "e1", key: KEY("e1.png"), contentType: "image/png", size: 68, phase: "BEFORE", createdBy: d.LUIS, createdAt: "2026-12-17T16:20:00Z", permissions: MINE },
  { id: "e2", key: KEY("e2.png"), contentType: "image/png", size: 68, phase: "AFTER", createdBy: "u-supervisor", createdAt: "2026-12-17T16:55:00Z", permissions: NONE },
];
const t3Evidence = (perm = NONE) => [
  { id: "a1", key: KEY("a1.png"), contentType: "image/png", size: 68, phase: "BEFORE", createdBy: d.LUIS, createdAt: "2026-12-14T16:20:00Z", permissions: perm },
  { id: "a2", key: KEY("a2.png"), contentType: "image/png", size: 68, phase: "AFTER", createdBy: d.LUIS, createdAt: "2026-12-14T16:55:00Z", permissions: perm },
];

test("S8-01 (1, 7): el autor ve el menú en su foto con la tarea abierta; nada en la de otro ni en una terminada; DoD visual", async ({ page }, info) => {
  const w = world({ t2: t2Evidence(), t3: t3Evidence() });
  await open(page, "OPERATIVO", w.api, "t2");
  await expect(page.getByTestId("evidence-menu-e1")).toBeVisible();
  await expect(page.getByTestId("evidence-menu-e2")).toHaveCount(0);
  await page.getByTestId("evidence-menu-e1").click();
  await expect(page.getByTestId("evidence-move-e1")).toContainText("Mover a Después");
  await expect(page.getByTestId("evidence-replace-e1")).toContainText("Reemplazar foto");
  await expect(page.getByTestId("evidence-remove-e1")).toContainText("Quitar evidencia");
  await noInternals(page);
  await settled(page);
  await assertDodVisual(page);
  await capture(page, "task-evidence-menu", info.project.name);
  await page.keyboard.press("Escape");

  await page.goto("/tasks?taskId=t3");
  await expect(page.getByTestId("evidence-item-a1")).toBeVisible();
  await expect(page.locator("[data-testid^='evidence-menu-']")).toHaveCount(0);
});

test("S8-01 (2): el autor quita sin motivo; desaparece y queda en la actividad", async ({ page }) => {
  const w = world({ t2: t2Evidence() });
  let body: any = "none";
  w.api["POST /board/*/tasks/t2/attachments/e1/remove"] = (route) => {
    body = route.request().postDataJSON();
    w.evidence.t2 = w.evidence.t2.filter((a) => a.id !== "e1");
    w.events.t2 = [{ id: "ev1", type: "EVIDENCE_REMOVED", at: "2026-12-18T16:40:00Z", actorId: d.LUIS, actorName: "Luis Pérez", attachmentId: "e1", phase: "BEFORE", byAuthor: true }];
    return route.fulfill({ status: 204, body: "" });
  };
  await open(page, "OPERATIVO", w.api, "t2");
  await page.getByTestId("evidence-menu-e1").click();
  await page.getByTestId("evidence-remove-e1").click();
  const dialog = page.getByTestId("evidence-remove-dialog");
  await expect(dialog).toContainText("¿Quitar esta evidencia?");
  await expect(page.getByTestId("evidence-remove-reason")).toHaveCount(0);
  await page.getByTestId("evidence-remove-confirm").click();
  await expect(page.getByTestId("toast").last()).toContainText("Evidencia quitada");
  expect(body).toEqual({});
  await expect(page.getByTestId("evidence-item-e1")).toHaveCount(0);
  await expect(page.getByTestId("timeline-evidence-removed")).toContainText("Evidencia retirada por su autor, Luis Pérez");
  await expect(page.getByTestId("timeline-evidence-removed")).toContainText("Foto del antes");
});

test("S8-01 (3, 7): la administradora retira con motivo en una tarea terminada; Banner y DoD visual del diálogo", async ({ page }, info) => {
  const w = world({ t3: t3Evidence(ADMIN) });
  let sent: any = null;
  w.api["POST /board/*/tasks/t3/attachments/a1/remove"] = (route) => {
    sent = route.request().postDataJSON();
    w.evidence.t3 = w.evidence.t3.filter((a) => a.id !== "a1");
    w.events.t3 = [{ id: "ev2", type: "EVIDENCE_REMOVED", at: "2026-12-18T16:41:00Z", actorName: "Ana Ruiz", attachmentId: "a1", phase: "BEFORE", reason: sent.reason, byAuthor: false }];
    return route.fulfill({ status: 204, body: "" });
  };
  await open(page, "ADMINISTRADOR", w.api, "t3");
  await expect(page.getByTestId("task-before-after")).toBeVisible();
  await page.getByTestId("evidence-menu-a1").click();
  await expect(page.getByTestId("evidence-remove-a1")).toContainText("Retirar evidencia");
  await expect(page.getByTestId("evidence-move-a1")).toHaveCount(0);
  await expect(page.getByTestId("evidence-replace-a1")).toHaveCount(0); // S8-REV-01: tarea terminada → solo Retirar
  await page.getByTestId("evidence-remove-a1").click();
  const dialog = page.getByTestId("evidence-remove-dialog");
  await expect(dialog).toContainText("¿Retirar esta evidencia?");
  await expect(dialog).toContainText("Luis Pérez la subió el 14 dic 2026");
  await expect(dialog).toContainText("Esta tarea ya está terminada.");
  const confirm = page.getByTestId("evidence-remove-confirm");
  await expect(confirm).toBeDisabled();
  await page.getByTestId("evidence-remove-reason").fill("ab");
  await expect(confirm).toBeDisabled();
  await expect(dialog).toContainText("Escribe un motivo de 3 a 300 caracteres.");
  await page.getByTestId("evidence-remove-reason").fill("Foto de otro condominio");
  await expect(confirm).toBeEnabled();
  await expect(dialog).toContainText("23/300");
  await noInternals(page);
  await settled(page);
  await assertDodVisual(page);
  await capture(page, "evidence-remove-dialog", info.project.name);
  await confirm.click();
  await expect(page.getByTestId("toast").last()).toContainText("Evidencia retirada");
  expect(sent).toEqual({ reason: "Foto de otro condominio" });
  await expect(page.getByTestId("task-before-after")).toHaveCount(0);
  const ev = page.getByTestId("timeline-evidence-removed");
  await expect(ev).toContainText("Evidencia retirada por Ana Ruiz");
  await expect(ev).toContainText("Motivo: Foto de otro condominio");
});

test("S8-01 (4): mover a Después con PATCH, sin recargar, y la actividad lo dice", async ({ page }) => {
  const w = world({ t2: t2Evidence() });
  let patch: any = null;
  w.api["PATCH /board/*/tasks/t2/attachments/e1"] = (route) => {
    patch = route.request().postDataJSON();
    w.events.t2 = [{ id: "ev3", type: "EVIDENCE_PHASE_CHANGED", at: "2026-12-18T16:41:00Z", actorName: "Luis Pérez", attachmentId: "e1", phase: "AFTER", fromPhase: "BEFORE", toPhase: "AFTER", byAuthor: true }];
    return route.fulfill({ json: { ...t2Evidence()[0], phase: "AFTER" } });
  };
  const api = await open(page, "OPERATIVO", w.api, "t2");
  await expect(page.getByTestId("evidence-item-e1")).toBeVisible();
  const before = api.log.filter((r) => r.method === "GET" && r.path.endsWith("/attachments")).length;
  await page.getByTestId("evidence-menu-e1").click();
  await page.getByTestId("evidence-move-e1").click();
  await expect(page.getByTestId("toast").last()).toContainText("Movida a Después");
  expect(patch).toEqual({ phase: "AFTER" });
  await expect(page.getByTestId("evidence-group-after").getByTestId("evidence-item-e1")).toBeVisible();
  expect(api.log.filter((r) => r.method === "GET" && r.path.endsWith("/attachments")).length).toBe(before);
  await expect(page.getByTestId("timeline-evidence-moved")).toContainText("Luis Pérez movió una foto de Antes a Después");
});

test("S9-02 (ARQ-58): si falla Mover desde el visor, el visor vuelve a la fase anterior", async ({ page }) => {
  const w = world({ t2: t2Evidence() });
  w.api["PATCH /board/*/tasks/t2/attachments/e1"] = (route) => route.fulfill({ status: 500, json: { message: "x" } });
  await open(page, "OPERATIVO", w.api, "t2");
  await page.getByTestId("evidence-item-e1").click();
  await expect(page.getByTestId("viewer-move")).toContainText("Mover a Después");
  await page.getByTestId("viewer-move").click();
  await expect(page.getByTestId("toast").last()).toContainText("No pudimos mover la evidencia.");
  await expect(page.getByTestId("viewer-move")).toContainText("Mover a Después");
  await expect(page.getByTestId("evidence-viewer")).toContainText("Antes ·");
});

test("S8-01 (5): reemplazar sube la nueva ANTES de retirar la anterior; cancelar no retira nada", async ({ page }) => {
  const w = world({ t2: t2Evidence() });
  const order: string[] = [];
  w.api["POST /files"] = (route) => { order.push("files"); return route.fulfill({ status: 201, json: { key: KEY("n1.png"), fileName: "nueva.png", contentType: "image/png", size: 68 } }); };
  w.api["POST /board/*/tasks/t2/attachments/complete"] = (route) => {
    order.push("complete");
    return route.fulfill({ json: { id: "n1", key: KEY("n1.png"), contentType: "image/png", size: 68, phase: "BEFORE", createdBy: d.LUIS, createdAt: "2026-12-18T16:42:00Z", permissions: MINE } });
  };
  w.api["POST /board/*/tasks/t2/attachments/e1/remove"] = (route) => { order.push("remove"); return route.fulfill({ status: 204, body: "" }); };
  await open(page, "OPERATIVO", w.api, "t2");

  // cancelar el selector: no hay retiro
  await page.getByTestId("evidence-menu-e1").click();
  const [cancelled] = await Promise.all([page.waitForEvent("filechooser"), page.getByTestId("evidence-replace-e1").click()]);
  expect(cancelled).toBeTruthy();
  await page.waitForTimeout(300);
  expect(order).toEqual([]);

  await page.getByTestId("evidence-menu-e1").click();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByTestId("evidence-replace-e1").click()]);
  await chooser.setFiles({ name: "nueva.png", mimeType: "image/png", buffer: d.PNG_1PX });
  await expect(page.getByTestId("toast").last()).toContainText("Evidencia reemplazada");
  expect(order).toEqual(["files", "complete", "remove"]);
  await expect(page.getByTestId("evidence-item-n1")).toBeVisible();
  await expect(page.getByTestId("evidence-item-e1")).toHaveCount(0);
});

test("S8-01 (6): 409 al quitar avisa y recarga; un motivo con etiquetas se muestra literal", async ({ page }) => {
  const w = world({ t2: t2Evidence() }, {
    t2: [{ id: "ev9", type: "EVIDENCE_REMOVED", at: "2026-12-18T15:00:00Z", actorName: "Ana Ruiz", attachmentId: "x", phase: "AFTER", reason: "<b>hola</b>", byAuthor: false }],
  });
  w.api["POST /board/*/tasks/t2/attachments/e1/remove"] = (route) => {
    w.evidence.t2 = w.evidence.t2.map((a) => ({ ...a, permissions: NONE }));
    return route.fulfill({ status: 409, json: { code: "TASK_CLOSED", message: "La tarea ya se cerró", status: 409 } });
  };
  const api = await open(page, "OPERATIVO", w.api, "t2");
  await expect(page.getByTestId("timeline-evidence-removed")).toContainText("Motivo: <b>hola</b>");
  await page.getByTestId("evidence-menu-e1").click();
  await page.getByTestId("evidence-remove-e1").click();
  await page.getByTestId("evidence-remove-confirm").click();
  await expect(page.getByTestId("toast").last()).toContainText("La tarea ya se cerró; pide a la administración que la retire.");
  await expect.poll(() => api.log.filter((r) => r.method === "GET" && r.path.endsWith("/t2/attachments")).length).toBeGreaterThan(1);
  await page.getByTestId("evidence-remove-cancel").click();
  await expect(page.getByTestId("evidence-menu-e1")).toHaveCount(0);
});

test("S8-01: si la bitácora falla, la actividad se ve y avisa en una línea", async ({ page }) => {
  const w = world({ t2: t2Evidence() });
  w.api["GET /board/*/tasks/*/events"] = { status: 500, body: {} };
  await open(page, "OPERATIVO", w.api, "t2");
  await expect(page.getByTestId("timeline-events-error")).toContainText("No pudimos cargar todos los movimientos.");
  await expect(page.getByTestId("task-timeline")).toBeVisible();
});
