// TAREAS-ORG: "Tareas" de la empresa (ADMINISTRADOR / SUPERVISOR) con la API simulada. Reloj 15 dic 2026 18:00 CDMX.
// El mock de GET /board/tasks/org aplica los mismos filtros que el servidor (condominio, responsable, estado,
// vencidas) para comprobar que la pantalla los manda. Capturas con CAPTURE_DIR=<carpeta>.
import { expect, test, type Page, type Route } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";
import type { TaskDto } from "../../components/tasks/api";

const TASK_ENUMS = /\b(OPEN|IN_PROGRESS|IN PROGRESS|DONE|CANCELED|ARCHIVED)\b/;

const board2Tasks: TaskDto[] = [
  { id: "t21", boardId: d.BOARD2, orgId: d.ORG, title: "Limpiar cisterna de Arboledas", assigneeId: "u-supervisor", dueDate: "2026-12-18",
    status: "IN_PROGRESS", createdAt: "2026-12-13T15:00:00Z", updatedAt: "2026-12-14T15:00:00Z" },
  { id: "t22", boardId: d.BOARD2, orgId: d.ORG, title: "Cambiar chapa del portón", status: "OPEN",
    createdAt: "2026-12-14T15:00:00Z", updatedAt: "2026-12-14T15:00:00Z" },
];
const ALL = [...d.tasks, ...board2Tasks];
const startOfToday = "2026-12-15"; // CDMX

function orgTasks(visibleBoards: string[]) {
  return (route: Route) => {
    const u = new URL(route.request().url());
    const p = u.searchParams;
    const status = p.get("status")?.split(",");
    let xs = ALL.filter((t) => visibleBoards.includes(t.boardId));
    if (p.get("boardId")) {
      if (!visibleBoards.includes(p.get("boardId")!)) return route.fulfill({ status: 403, json: {} });
      xs = xs.filter((t) => t.boardId === p.get("boardId"));
    }
    if (p.get("unassigned") === "true") xs = xs.filter((t) => !t.assigneeId);
    else if (p.get("assigneeId")) xs = xs.filter((t) => t.assigneeId === p.get("assigneeId"));
    if (p.get("overdue") === "true") xs = xs.filter((t) => ["OPEN", "IN_PROGRESS"].includes(String(t.status)) && !!t.dueDate && t.dueDate < startOfToday);
    else if (status) xs = xs.filter((t) => status.includes(String(t.status)));
    else xs = xs.filter((t) => t.status !== "ARCHIVED");
    const q = p.get("q")?.toLowerCase();
    if (q) xs = xs.filter((t) => t.title.toLowerCase().includes(q));
    const size = Number(p.get("size") ?? 50);
    return route.fulfill({ json: { content: xs.slice(0, size), totalElements: xs.length, last: xs.length <= size } });
  };
}

function api(role: d.Role, boards = d.boards): ApiMap {
  return {
    "/auth/me": { body: d.me(role, role === "SUPERVISOR" ? "Ana López" : "Rosa Díaz") },
    "/user/users": { body: d.people },
    "GET /board/tasks/org": orgTasks(boards.map((b) => b.id)),
    "GET /board/boards": { body: { content: boards } },
    "GET /board/boards/*/tasks": { body: { content: ALL.filter((t) => t.boardId === d.BOARD) } },
    "GET /board/tasks/*": (route) => {
      const id = new URL(route.request().url()).pathname.split("/").pop()!;
      const t = ALL.find((x) => x.id === id);
      return t ? route.fulfill({ json: t }) : route.fulfill({ status: 404, json: {} });
    },
    "GET /board/*/tasks/*/attachments": { body: [] },
    "GET /board/*/tasks/*/comments": { body: [] },
    "GET /board/*/tasks/*/events": { body: [] },
  };
}

async function open(page: Page, role: d.Role = "ADMINISTRADOR", boards = d.boards) {
  await fixClock(page);
  await login(page, role);
  const m = await mockApi(page, api(role, boards));
  await page.goto("/org-tasks");
  await expect(page.getByTestId("org-tasks")).toBeVisible();
  return m;
}

const rows = (page: Page, mobile: boolean) =>
  mobile ? page.locator("[data-testid^='org-task-card-']") : page.locator("[data-testid^='org-tasks-table-row-']");

async function capture(page: Page, name: string, project: string) {
  const dir = process.env.CAPTURE_DIR;
  if (!dir) return;
  await page.screenshot({ path: `${dir}/${name}-${project === "mobile" ? "390" : "1366"}.png`, fullPage: true });
}

test("TAREAS-ORG: el administrador ve las tareas de sus 2 condominios con responsable y estado en español", async ({ page }, info) => {
  const mobile = info.project.name === "mobile";
  await open(page);
  await expect(page.getByText("Todas las tareas de tus condominios")).toBeVisible();
  await expect(page.getByTestId("org-kpi-open")).toContainText("3");        // t1, t4, t22
  await expect(page.getByTestId("org-kpi-in-progress")).toContainText("2"); // t2, t21
  await expect(page.getByTestId("org-kpi-overdue")).toContainText("1");     // t1
  await expect(page.getByTestId("org-kpi-unassigned")).toContainText("2");  // t4, t22
  await expect(page.getByTestId("org-tasks-tabs")).toContainText("Activas (5)");

  const list = rows(page, mobile);
  await expect(list).toHaveCount(5);
  const body = page.locator("body");
  await expect(body).toContainText("Torres del Sol");
  await expect(body).toContainText("Arboledas");
  await expect(body).toContainText("Luis Pérez");
  await expect(body).toContainText("Ana López");
  await expect(body).toContainText("Sin asignar");
  await expect(body).toContainText("En curso");
  await expect(body).toContainText("Pendiente");
  await expect(body).toContainText("Vencida · venció hace 3 días");
  const text = await body.innerText();
  expect(text).not.toMatch(TASK_ENUMS);
  expect(text).not.toMatch(/\b[0-9a-f]{24}\b/);
  expect(text).not.toMatch(/\b\d{4}-\d{2}-\d{2}\b/);
  await assertDodVisual(page);
  await capture(page, "tareas-org-lista", info.project.name);

  await page.getByTestId("org-tab-done").click();
  await expect(list).toHaveCount(1);
  await expect(body).toContainText("Terminada");
});

test("TAREAS-ORG: filtro por condominio y por responsable se mandan al servidor", async ({ page }, info) => {
  const mobile = info.project.name === "mobile";
  const { log } = await open(page);
  const list = rows(page, mobile);
  await expect(list).toHaveCount(5);
  await page.getByTestId("org-tasks-board").selectOption(d.BOARD2);
  await expect(list).toHaveCount(2);
  await expect(page.locator("body")).toContainText("Limpiar cisterna de Arboledas");
  await expect(page.locator("body")).not.toContainText("Reparar fuga en la cisterna");
  expect(log.some((l) => l.path === "/board/tasks/org")).toBe(true);
  await expect(page.getByTestId("org-kpi-open")).toContainText("1");

  await page.getByTestId("org-tasks-board").selectOption("");
  await page.getByTestId("org-tasks-assignee").selectOption({ label: "Sin asignar" });
  await expect(list).toHaveCount(2);
  await expect(page.locator("body")).toContainText("Cambiar chapa del portón");
  await expect(page.locator("body")).toContainText("Revisar bomba de la alberca");
});

test("TAREAS-ORG: agrupar por condominio muestra secciones con su conteo", async ({ page }, info) => {
  await open(page);
  await page.getByTestId("org-tasks-view-board").click();
  const g1 = page.getByTestId(`org-tasks-group-${d.BOARD}`);
  const g2 = page.getByTestId(`org-tasks-group-${d.BOARD2}`);
  await expect(g1).toContainText("Torres del Sol");
  await expect(page.getByTestId(`org-tasks-group-count-${d.BOARD}`)).toContainText("3 tareas");
  await expect(g2).toContainText("Arboledas");
  await expect(page.getByTestId(`org-tasks-group-count-${d.BOARD2}`)).toContainText("2 tareas");
  await expect(g2).toContainText("Cambiar chapa del portón");
  await assertDodVisual(page);
  await capture(page, "tareas-org-por-condominio", info.project.name);
});

test("TAREAS-ORG: pulsar una tarea abre el detalle existente del condominio", async ({ page }, info) => {
  const mobile = info.project.name === "mobile";
  await open(page);
  const target = mobile ? page.getByTestId("org-task-card-t21") : page.getByTestId("org-tasks-table-row-t21");
  await target.click();
  await expect(page).toHaveURL(new RegExp(`/board-tasks\\?.*boardId=${d.BOARD2}.*taskId=t21|/board-tasks\\?.*taskId=t21.*boardId=${d.BOARD2}`));
  await expect(page.getByTestId("task-detail")).toBeVisible();
  await expect(page.getByTestId("task-detail")).toContainText("Limpiar cisterna de Arboledas");
});

test("TAREAS-ORG: el supervisor solo ve su condominio en el filtro y en la lista", async ({ page }, info) => {
  const mobile = info.project.name === "mobile";
  await open(page, "SUPERVISOR", [d.boards[0]]);
  const opts = await page.getByTestId("org-tasks-board").locator("option").allInnerTexts();
  expect(opts).toEqual(["Todos", "Torres del Sol"]);
  await expect(rows(page, mobile)).toHaveCount(3);
  await expect(page.locator("body")).not.toContainText("Arboledas");
  await expect(page.locator("body")).not.toContainText("Cambiar chapa del portón");
});

test("TAREAS-ORG: 'Tareas' en la navegación de la empresa", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "la barra lateral solo se verifica en escritorio");
  await open(page);
  const item = page.getByTestId("nav-item-org-tasks");
  await expect(item).toBeVisible();
  await expect(item).toContainText("Tareas");
  await expect(item).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("nav-item-tasks")).toContainText("Mis tareas");
});
