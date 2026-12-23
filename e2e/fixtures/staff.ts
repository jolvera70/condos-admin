// e2e/fixtures/staff.ts — UI-PERSONAL (ui-op-cond.md, PR 1): datos y API simulada de las secciones del condominio
// para el personal (operativo, administrador y supervisor). Reloj de la especificación: 22 dic 2026 en CDMX.
// Todos los enums del backend aparecen en los datos: ninguno debe verse en la UI.
import type { Route } from "@playwright/test";
import * as d from "./data";
import type { ApiMap } from "./harness";

export const T = d.BOARD; // Torres del Sol (el operativo tiene tareas aquí)
export const A = d.BOARD2; // Arboledas (sin tareas del operativo)
/** 22 dic 2026 14:00 CDMX. */
export const NOW = "2026-12-22T20:00:00Z";

export const boardList = [
  { id: T, orgId: d.ORG, name: "Torres del Sol", status: "ACTIVE", supervisorUserId: "u-supervisor", supervisorName: "Ana López" },
  { id: A, orgId: d.ORG, name: "Arboledas", status: "ACTIVE" },
];

export const units = [
  // S10-03: Casa 1 con 2 personas con acceso (propietaria e inquilino); Casa 10 llena (4 de 4)
  { id: "un1", boardId: T, orgId: d.ORG, identifier: "Casa 1", ownerName: "Lucía Pérez", residentUserId: "c1", residentUserIds: ["c1", "c2"], committeeMember: true, status: "ACTIVE" },
  { id: "un2", boardId: T, orgId: d.ORG, identifier: "Casa 2", ownerName: "Jorge Ruiz", residentUserIds: [], status: "ACTIVE" },
  { id: "un10", boardId: T, orgId: d.ORG, identifier: "Casa 10", residentUserId: "c3", residentUserIds: ["c3", "c4", "c5", "c6"], status: "ACTIVE" },
  { id: "un3", boardId: T, orgId: d.ORG, identifier: "Casa 3", ownerName: "Rosa Díaz", status: "INACTIVE" },
];

export const charges = [
  { id: "ch3", unitId: "un1", concept: "Cuota enero 2027", amount: "1200.00", paidAmount: "0.00", dueDate: "2027-01-10T06:00:00Z", status: "PENDING" },
  { id: "ch2", unitId: "un1", concept: "Cuota diciembre 2026", amount: "1500.00", paidAmount: "500.00", dueDate: "2026-12-10T06:00:00Z", status: "PARTIALLY_PAID" },
  { id: "ch1", unitId: "un1", concept: "Cuota noviembre 2026", amount: "1200.00", paidAmount: "0.00", dueDate: "2026-11-10T06:00:00Z", status: "OVERDUE" },
  { id: "ch4", unitId: "un1", concept: "Cuota octubre 2026", amount: "1200.00", paidAmount: "1200.00", dueDate: "2026-10-10T06:00:00Z", status: "PAID" },
  { id: "ch5", unitId: "un1", concept: "Cuota extraordinaria", amount: "300.00", paidAmount: "0.00", dueDate: "2026-12-30T06:00:00Z", status: "CANCELLED" },
];
export const pendingPayments = [
  { id: "p1", boardId: T, unitId: "un2", amount: "800.00", method: "CASH", reconciliationStatus: "PENDING", reportedAt: "2026-12-21T18:00:00Z" },
  { id: "p2", boardId: T, unitId: "zz-desconocida", amount: "450.00", method: "TRANSFER", reconciliationStatus: "PENDING", reportedAt: "2026-12-20T18:00:00Z" },
];

export const expenses = [
  { id: "e1", boardId: T, concept: "Mantenimiento de elevador", category: "MAINTENANCE", providerName: "Elevadores MX", amount: "4500.00",
    method: "TRANSFER", expenseDate: "2026-12-05", period: "2026-12", receiptFileId: `orgs/${d.ORG}/expense-receipt/e1.pdf`, receiptFileName: "factura-elevador.pdf", status: "ACTIVE" },
  { id: "e2", boardId: T, concept: "Recibo de luz", category: "SERVICES", providerName: "CFE", amount: "2300.00", method: "CASH",
    expenseDate: "2026-12-12", period: "2026-12", status: "ACTIVE" },
  { id: "e3", boardId: T, concept: "Pintura del acceso", category: "SUPPLIERS", amount: "1000.00", method: "CARD",
    expenseDate: "2026-12-02", period: "2026-12", status: "CANCELLED" },
];

const LONG = Array.from({ length: 10 }, (_, i) => `Línea ${i + 1} del aviso para los condóminos.`).join("\n");
export const announcements = [
  { id: "an1", boardId: T, title: "Corte de agua el sábado", body: LONG, attachmentFileId: `orgs/${d.ORG}/announcement/aviso.pdf`,
    attachmentFileName: "aviso-corte.pdf", status: "ACTIVE", createdAt: "2026-12-20T15:00:00Z" },
  { id: "an2", boardId: T, title: "Posada navideña", body: "Los esperamos en el salón de fiestas.", status: "ACTIVE", createdAt: "2026-12-10T15:00:00Z" },
  { id: "an3", boardId: T, title: "Asamblea 2025", body: "Acta disponible en administración.", status: "ARCHIVED", createdAt: "2025-11-10T15:00:00Z" },
];

export const amenities = [
  { id: "am1", boardId: T, name: "Alberca", description: "Alberca techada con regaderas.", openTime: "08:00", closeTime: "20:00", slotDurationMinutes: 60,
    maxPeoplePerReservation: 10, maxReservationsPerUnitPerDay: 1, maxReservationsPerDay: 8, advanceBookingDays: 30,
    blockedDates: [{ date: "2026-12-25", reason: "Navidad" }, { date: "2027-01-01", reason: "Año nuevo" }], recurringBlocks: [], status: "ACTIVE" },
  { id: "am2", boardId: T, name: "Salón de fiestas", description: "", maxReservationsPerUnitPerDay: 1, blockedDates: [], recurringBlocks: [], status: "ACTIVE" },
  { id: "am3", boardId: T, name: "Gimnasio", description: "En remodelación.", blockedDates: [], recurringBlocks: [], status: "INACTIVE" },
];

export const reservations = [
  { id: "r1", boardId: T, amenityId: "am1", unitId: "un1", date: "2026-12-22", startTime: "10:00", endTime: "11:00", peopleCount: 4, note: "Cumpleaños", status: "CONFIRMED" },
  { id: "r2", boardId: T, amenityId: "am2", unitId: "un2", date: "2026-12-24", startTime: "18:00", endTime: "22:00", peopleCount: 30, status: "CONFIRMED" },
  { id: "r3", boardId: T, amenityId: "am1", unitId: "un2", date: "2026-12-23", startTime: "12:00", endTime: "13:00", peopleCount: 2, status: "CANCELLED" },
  { id: "r4", boardId: T, amenityId: "am1", unitId: "zz-desconocida", date: "2026-12-26", startTime: "09:00", endTime: "10:00", peopleCount: 1, status: "CONFIRMED" },
];

export const people = [
  { id: d.LUIS, fullName: "Luis Pérez", email: "luis@example.test", orgs: [{ orgId: d.ORG, role: "OPERATIVO", status: "ACTIVE" }] },
  { id: "u-supervisor", fullName: "Ana López", email: "ana@example.test", orgs: [{ orgId: d.ORG, role: "SUPERVISOR", status: "ACTIVE" }] },
  { id: "u-op2", fullName: "Pedro Ramírez", email: "pedro@example.test", orgs: [{ orgId: d.ORG, role: "OPERATIVO", status: "ACTIVE" }] },
  { id: "c1", fullName: "Lucía Pérez", email: "lucia@example.test", orgs: [{ orgId: d.ORG, role: "CONDOMINO", status: "ACTIVE" }] },
];

export const boardTasks = [
  { id: "t1", boardId: T, orgId: d.ORG, title: "Fuga en la cisterna", description: "Cuarto de máquinas.", status: "OPEN", reportedBy: "c1", createdAt: "2026-12-18T15:00:00Z" },
  { id: "t2", boardId: T, orgId: d.ORG, title: "Luz del pasillo B", description: "", status: "IN_PROGRESS", reportedBy: "u-desconocido", createdAt: "2026-12-20T15:00:00Z" },
  { id: "t3", boardId: T, orgId: d.ORG, title: "Pintar barandal", status: "DONE", reportedBy: d.LUIS, createdAt: "2026-12-01T15:00:00Z" },
  { id: "t4", boardId: T, orgId: d.ORG, title: "Revisar portón eléctrico", status: "OPEN", assigneeId: d.LUIS, reportedBy: d.LUIS, createdAt: "2026-12-21T15:00:00Z" },
];
export const myReported = [
  { ...boardTasks[3] },
  { id: "t7", boardId: A, orgId: d.ORG, title: "Barrer estacionamiento", status: "OPEN", reportedBy: d.LUIS, createdAt: "2026-12-19T15:00:00Z" },
];
/** Tareas asignadas al operativo: solo en Torres del Sol → puede usar archivos ahí, no en Arboledas. */
export const myTasks = [boardTasks[3]];

const page = (content: unknown[]) => ({ content, totalElements: content.length, last: true });

export type Call = { method: string; path: string; query: string; body: any };

/** API base del personal; `calls` registra las escrituras y las peticiones que interesan a los criterios. */
export function staffApi(role: d.Role, over: ApiMap = {}) {
  const calls: Call[] = [];
  const rec = (status = 200, json: unknown = {}) => (route: Route) => {
    const r = route.request();
    const u = new URL(r.url());
    calls.push({ method: r.method(), path: u.pathname.replace(/^.*\/condos\/api/, ""), query: u.search, body: r.postDataJSON?.() ?? null });
    return route.fulfill({ status, json });
  };
  const map: ApiMap = {
    "/auth/me": { body: d.me(role, role === "OPERATIVO" ? "Luis Pérez" : "Ana Ruiz") },
    "GET /board/boards": { body: page(boardList) },
    [`GET /board/boards/${T}`]: { body: boardList[0] },
    [`GET /board/boards/${T}/units`]: { body: page(units) },
    [`GET /board/boards/${A}/units`]: { body: page([]) },
    // como el servidor: `status` filtra (un solo valor por petición)
    "GET /billing/charges": (route: Route) => {
      const st = new URL(route.request().url()).searchParams.get("status");
      return rec(200, page(st ? charges.filter((c) => c.status === st) : charges))(route);
    },
    "GET /billing/payments": { body: page(pendingPayments) },
    [`GET /billing/boards/${T}/expenses`]: rec(200, page(expenses)),
    [`GET /billing/boards/${A}/expenses`]: rec(200, page([])),
    [`GET /board/boards/${T}/announcements`]: rec(200, announcements),
    [`GET /board/boards/${A}/announcements`]: rec(200, []),
    [`GET /board/boards/${T}/amenities`]: { body: amenities },
    [`GET /board/boards/${A}/amenities`]: { body: [] },
    [`GET /board/boards/${T}/reservations`]: rec(200, reservations),
    [`GET /board/boards/${A}/reservations`]: rec(200, []),
    [`GET /board/amenities/*/reservations`]: { body: reservations },
    [`GET /board/boards/${T}/tasks`]: { body: page(boardTasks) },
    [`GET /board/boards/${A}/tasks`]: { body: page([]) },
    "GET /board/tasks": (route: Route) => {
      const q = new URL(route.request().url()).searchParams;
      return route.fulfill({ json: page(q.get("assigneeId") === "me" ? myTasks : q.get("reportedBy") === "me" ? myReported : []) });
    },
    "GET /user/users": { body: people },
    "GET /billing/stats/collection-by-board/mine": { body: { boardId: T, percentage: 72 } },
    "POST /board/boards/*/units": rec(201, { id: "un-new" }),
    "PUT /board/units/*": rec(200, {}),
    "PATCH /board/units/*/status": rec(200, {}),
    "POST /user/users": rec(200, { id: "c-new" }),
    "POST /board/units/*/residents": rec(200, {}),
    "DELETE /board/units/*/residents/*": rec(200, {}),
    "POST /board/boards/*/announcements": rec(201, {}),
    "PATCH /board/announcements/*": rec(200, {}),
    "PATCH /board/announcements/*/archive": rec(200, {}),
    "POST /billing/boards/*/expenses": rec(201, {}),
    "PATCH /billing/expenses/*/cancel": rec(200, {}),
    "POST /billing/boards/*/payments": rec(201, {}),
    "POST /billing/units/*/payment-reminder": rec(200, {}),
    "POST /board/boards/*/amenities": rec(201, {}),
    "PUT /board/amenities/*": rec(200, {}),
    "PATCH /board/amenities/*/status": rec(200, {}),
    "PATCH /board/reservations/*/cancel": rec(200, {}),
    "POST /board/boards/*/tasks": rec(201, { id: "t-new" }),
    "PUT /board/tasks/*": rec(200, {}),
    "POST /files": rec(201, { key: `orgs/${d.ORG}/x/archivo.pdf`, fileName: "archivo.pdf", contentType: "application/pdf", size: 10 }),
    ...over,
  };
  return { map, calls, rec };
}

/** Query de las rutas del administrador. */
export const adminQs = (boardId = T, boardName = "Torres del Sol") =>
  `boardId=${boardId}&orgId=${d.ORG}&boardName=${encodeURIComponent(boardName)}`;

/**
 * Abre una pantalla del operativo, directo o por su navegación (`nav`). Desde S11-07 (ARQ-60b) Incidencias y Reservas
 * del operativo viven en `/operativo/incidencias` y `/operativo/reservas`.
 */
export async function gotoOperator(page: import("@playwright/test").Page, path: string, nav?: RegExp) {
  if (!nav) { await page.goto(path); return; }
  await page.goto("/pagos");
  await page.getByTestId("op-payments").waitFor();
  const menu = page.getByTestId("topbar-menu");
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("link", { name: nav }).first().click();
}

/** Texto visible sin enums, ids de 24 caracteres, emojis ni vocabulario viejo. */
export async function noInternals(page: import("@playwright/test").Page) {
  const { expect } = await import("@playwright/test");
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/\b(ACTIVE|INACTIVE|ARCHIVED|CONFIRMED|CANCELLED|CANCELED|OPEN|IN_PROGRESS|DONE|PENDING|OVERDUE|PARTIALLY_PAID|PAID|CASH|TRANSFER|CARD|SERVICES|MAINTENANCE|SUPPLIERS|ACTIVA|BAJA|CANCELADO)\b/);
  expect(text).not.toMatch(/\b[0-9a-f]{24}\b/);
  expect(text).not.toMatch(/colonia|Domicilios|Amenidad|YYYY-MM-DD|Próximamente/i);
  expect(text.replace(/[\u00A9\u00AE\u2122]/g, "")).not.toMatch(/\p{Extended_Pictographic}/u);
}

/** Capturas "después" con CAPTURE_DIR=<carpeta>. */
export async function capture(page: import("@playwright/test").Page, name: string, project: string) {
  const dir = process.env.CAPTURE_DIR;
  if (!dir) return;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dir}/${name}-despues-${project === "mobile" ? "390" : "1366"}.png`, fullPage: true });
}

/** Elige un condominio en el selector del operativo. */
export async function pickBoard(page: import("@playwright/test").Page, id: string) {
  await page.getByTestId("op-board-picker").click();
  await page.getByTestId(`op-board-${id}`).click();
}
