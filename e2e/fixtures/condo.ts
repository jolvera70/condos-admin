// e2e/fixtures/condo.ts — UI-CONDOMINO (ui-op-cond.md, PR 2): datos y API simulada de las pantallas del condómino.
// Reloj de la especificación: 22 dic 2026 21:00 en CDMX (después de las 18:00: en UTC ya es el 23).
// Dos unidades en condominios distintos para probar que todo sigue a la unidad elegida en el shell (OC-6).
// Todos los enums del backend aparecen en los datos: ninguno debe verse en la UI.
import type { Page, Route } from "@playwright/test";
import * as d from "./data";
import type { ApiMap } from "./harness";

export const NOW = "2026-12-23T03:00:00Z"; // 22 dic 2026 21:00 CDMX
export const B1 = d.BOARD;
export const B2 = d.BOARD2;
export const U1 = d.UNIT; // Torre A-302 (Torres del Sol)
export const U2 = "000000000000000000000c02"; // Casa 7 (Arboledas)

export const units = [
  { id: U1, boardId: B1, orgId: d.ORG, identifier: "Torre A-302", committeeMember: true, status: "ACTIVE" },
  { id: U2, boardId: B2, orgId: d.ORG, identifier: "Casa 7", committeeMember: false, status: "ACTIVE" },
];

export const reported = [
  { id: "i1", boardId: B1, orgId: d.ORG, title: "Se fundió la luz del pasillo", description: "Pasillo del piso 3, junto al elevador.", status: "OPEN", reportedBy: "u-condomino", createdAt: "2026-12-22T15:00:00Z" },
  { id: "i2", boardId: B1, orgId: d.ORG, title: "Fuga en el estacionamiento", description: "Gotea del techo en el cajón 12.", status: "IN_PROGRESS", reportedBy: "u-condomino", createdAt: "2026-12-18T15:00:00Z" },
  { id: "i3", boardId: B1, orgId: d.ORG, title: "Portón atorado", description: "", status: "DONE", reportedBy: "u-condomino", createdAt: "2026-12-01T15:00:00Z" },
  { id: "i4", boardId: B1, orgId: d.ORG, title: "Poda del jardín", status: "CANCELED", reportedBy: "u-condomino", createdAt: "2026-11-20T15:00:00Z" },
  { id: "i5", boardId: B2, orgId: d.ORG, title: "Bache en la entrada de Arboledas", status: "OPEN", reportedBy: "u-condomino", createdAt: "2026-12-20T15:00:00Z" },
];

export const evidenceI1 = [
  { id: "ev1", key: `orgs/${d.ORG}/task-attachment/ev1.png`, contentType: "image/png", size: 68, createdBy: "u-condomino", createdAt: "2026-12-22T15:01:00Z" },
];

const LONG = Array.from({ length: 10 }, (_, i) => `Línea ${i + 1} del aviso para los condóminos.`).join("\n");
export const announcementsB1 = [
  { id: "an1", boardId: B1, title: "Corte de agua el sábado", body: LONG, attachmentFileId: `orgs/${d.ORG}/announcement/aviso.pdf`,
    attachmentFileName: "aviso-corte.pdf", status: "ACTIVE", createdAt: "2026-12-19T15:00:00Z" },
  { id: "an2", boardId: B1, title: "Posada navideña", body: "Los esperamos en el salón de fiestas.", status: "ACTIVE", createdAt: "2026-12-01T15:00:00Z" },
];
export const announcementsB2 = [
  { id: "an9", boardId: B2, title: "Fumigación en Arboledas", body: "El lunes a las 9:00.", status: "ACTIVE", createdAt: "2026-12-21T15:00:00Z" },
];

export const amenities = [
  { id: "am1", boardId: B1, name: "Alberca", description: "Alberca techada con regaderas.", openTime: "08:00", closeTime: "12:00", slotDurationMinutes: 60,
    timeSlots: ["08:00", "09:00", "10:00", "11:00"], maxPeoplePerReservation: 10, maxReservationsPerUnitPerDay: 1, maxReservationsPerDay: 8,
    advanceBookingDays: 30, blockedDates: [{ date: "2026-12-25", reason: "Navidad" }], recurringBlocks: [],
    notes: "Usa gorra de natación.", status: "ACTIVE" },
  { id: "am2", boardId: B1, name: "Salón de fiestas", description: "", timeSlots: [], maxReservationsPerUnitPerDay: 1, blockedDates: [], recurringBlocks: [], status: "ACTIVE" },
];
export const amenitiesB2 = [
  { id: "am9", boardId: B2, name: "Asador", timeSlots: [], blockedDates: [], recurringBlocks: [], status: "ACTIVE" },
];

export const mine = [
  { id: "r1", boardId: B1, amenityId: "am1", unitId: U1, date: "2026-12-28", startTime: "10:00", endTime: "11:00", peopleCount: 4, note: "Cumpleaños", status: "CONFIRMED" },
  { id: "r2", boardId: B1, amenityId: "am2", unitId: U1, date: "2026-12-10", peopleCount: 30, status: "CONFIRMED" },
  { id: "r3", boardId: B1, amenityId: "am1", unitId: U1, date: "2026-12-30", startTime: "09:00", endTime: "10:00", peopleCount: 2, status: "CANCELLED" },
  { id: "r9", boardId: B2, amenityId: "am9", unitId: U2, date: "2026-12-29", peopleCount: 6, status: "CONFIRMED" },
];

export function availability(over: Record<string, unknown> = {}) {
  return { amenityId: "am1", date: "2026-12-22", maxReservationsPerDay: 8, confirmedCount: 1, remaining: 7, unitAlreadyReservedToday: false,
    allSlots: ["08:00", "09:00", "10:00", "11:00"], takenSlots: ["09:00"], blocked: false, blockReason: null, ...over };
}

/** Cuerpo JSON de la petición, o null (p. ej. multipart de /files). */
const json_ = (r: import("@playwright/test").Request) => { try { return r.postDataJSON?.() ?? null; } catch { return null; } };

export type Call = { method: string; path: string; query: string; body: any };

/** API del condómino; `calls` registra las peticiones (con query y cuerpo) que interesan a los criterios. */
export function condoApi(over: ApiMap = {}) {
  const calls: Call[] = [];
  const rec = (status = 200, json: unknown = {}) => (route: Route) => {
    const r = route.request();
    const u = new URL(r.url());
    calls.push({ method: r.method(), path: u.pathname.replace(/^.*\/condos\/api/, ""), query: u.search, body: json_(r) });
    return route.fulfill({ status, json });
  };
  const map: ApiMap = {
    "/auth/me": { body: d.me("CONDOMINO", "Marta Ruiz") },
    "/board/units/mine": { body: units },
    "/billing/account-statement/summary": { body: d.summary },
    "/billing/account-statement": { body: d.statement() },
    "/board/boards/*/payment-info": { body: d.paymentInfo },
    [`GET /board/boards/${B1}/announcements`]: rec(200, announcementsB1),
    [`GET /board/boards/${B2}/announcements`]: rec(200, announcementsB2),
    "GET /board/tasks": rec(200, { content: reported, totalElements: reported.length, last: true }),
    [`GET /board/${B1}/tasks/i1/attachments`]: { body: evidenceI1 }, // antes que el comodín: gana la primera que coincide
    "GET /board/*/tasks/*/attachments": { body: [] },
    "POST /board/boards/*/tasks": rec(201, { id: "i-new", boardId: B1, title: "x", status: "OPEN" }),
    "PUT /board/tasks/*": rec(200, {}),
    "POST /files": rec(201, { key: `orgs/${d.ORG}/task-attachment/foto.png`, contentType: "image/png", size: 68 }),
    "POST /board/*/tasks/*/attachments/complete": rec(200, { id: "ev-new", key: `orgs/${d.ORG}/task-attachment/foto.png`, contentType: "image/png", size: 68 }),
    [`GET /board/boards/${B1}/amenities`]: rec(200, amenities),
    [`GET /board/boards/${B2}/amenities`]: rec(200, amenitiesB2),
    "GET /board/amenities/*/availability": rec(200, availability()),
    "GET /board/reservations/mine": rec(200, mine),
    "POST /board/amenities/*/reservations": rec(201, { id: "r-new" }),
    "PATCH /board/reservations/*": rec(200, {}),
    "PATCH /board/reservations/*/cancel": rec(200, {}),
    "GET /billing/stats/collection-by-board/mine": rec(200, { boardId: B1, billed: 10000, collected: 7300, percentage: 73 }),
    "GET /files/orgs/*/task-attachment/*": (route: Route) => route.fulfill({ status: 200, contentType: "image/png", body: d.PNG_1PX }),
    ...over,
  };
  return { map, calls, rec };
}

/**
 * Abre una pantalla del condómino por su menú (se entra desde Inicio y se sigue el enlace). Desde S11-07 (ARQ-60b)
 * `/incidencias` y `/reservas` ya no chocan con las del operativo (`/operativo/…`); la URL directa también sirve.
 */
export async function gotoCondo(page: Page, route: string) {
  await page.goto("/");
  await page.getByTestId("balance-hero").or(page.getByTestId("co-no-unit")).first().waitFor();
  const menu = page.getByTestId("topbar-menu");
  if (await menu.isVisible()) await menu.click();
  await page.getByTestId(`nav-item-${route}`).first().click();
  // En móvil se espera a que el menú lateral (Modal con fundido) se desmonte: si no, axe lo ve a media opacidad y su
  // trampa de foco devuelve el foco al botón del menú mientras ya se escribe en la pantalla nueva.
  await page.getByTestId("app-drawer").waitFor({ state: "detached" });
}

/** Elige otra unidad en el selector del shell (en móvil, dentro del menú lateral, que después se cierra). */
export async function pickUnit(page: Page, identifier: string) {
  const menu = page.getByTestId("topbar-menu");
  const mobile = await menu.isVisible();
  if (mobile) await menu.click();
  await page.getByTestId("unit-selector").click();
  await page.getByTestId("unit-selector-menu").getByText(identifier, { exact: true }).click();
  if (mobile && await page.getByTestId("app-drawer").isVisible()) {
    await page.getByTestId("app-drawer").getByRole("button", { name: "Cerrar menú" }).click();
    await page.getByTestId("app-drawer").waitFor({ state: "detached" });
  }
}

/** Abre la sesión del condómino con el reloj de la especificación y la API simulada. */
export async function openCondo(page: Page, over: ApiMap = {}) {
  const { fixClock, login, mockApi } = await import("./harness");
  await fixClock(page, NOW);
  await login(page, "CONDOMINO");
  const a = condoApi(over);
  const res = await mockApi(page, a.map);
  return { ...a, ...res };
}
