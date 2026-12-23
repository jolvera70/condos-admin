/** S7: reglas del flujo de tareas con el reloj de la especificación (15 dic 2026 18:00 CDMX). Corre en 3 zonas. */
import type { TaskDto } from "../api";
import { movementText, reasonValid } from "../logic";
import { filterTab, isOverdue, mySections, myRecentDone, sortForTab, taskKpis, todayCdmx } from "../logic";

const NOW = new Date("2026-12-16T00:00:00Z"); // 15 dic 2026 18:00 CDMX
const t = (id: string, status: string, dueDate?: string | null, extra: Partial<TaskDto> = {}): TaskDto =>
  ({ id, boardId: "b", title: id, status, dueDate: dueDate ?? null, createdAt: "2026-12-10T15:00:00Z", ...extra } as TaskDto);

const tasks: TaskDto[] = [
  t("t1", "OPEN", "2026-12-12"),
  t("t2", "IN_PROGRESS", "2026-12-15"),
  t("t3", "DONE", null, { completedAt: "2026-12-14T17:00:00Z" }),
  t("t4", "OPEN", null),
  t("t5", "CANCELED", "2026-12-01"),
  t("t6", "ARCHIVED", null),
  t("t7", "DONE", null, { completedAt: "2026-11-30T17:00:00Z" }),
];

describe("tareas: vencimiento y KPIs", () => {
  it("vencida solo si está activa y la fecha ya pasó en CDMX", () => {
    expect(isOverdue(tasks[0], NOW)).toBe(true);
    expect(isOverdue(tasks[1], NOW)).toBe(false); // vence hoy
    expect(isOverdue(tasks[4], NOW)).toBe(false); // cancelada
  });
  it("KPIs del criterio visual 2", () => {
    expect(taskKpis(tasks, NOW)).toEqual({ open: 2, inProgress: 1, overdue: 1, doneThisMonth: 1, doneTotal: 2 });
  });
  it("hoy en CDMX", () => {
    expect(todayCdmx(NOW)).toBe("2026-12-15");
  });
});

describe("tareas: pestañas y orden", () => {
  it("Activas = OPEN + IN_PROGRESS; ARCHIVED nunca se lista", () => {
    expect(filterTab(tasks, "active", NOW).map((x) => x.id)).toEqual(["t1", "t2", "t4"]);
    expect(filterTab(tasks, "canceled", NOW).map((x) => x.id)).toEqual(["t5"]);
    expect(filterTab(tasks, "all", NOW).map((x) => x.id)).not.toContain("t6");
  });
  it("vencidas primero, luego por fecha y sin fecha al final", () => {
    expect(sortForTab(filterTab(tasks, "active", NOW), "active", NOW).map((x) => x.id)).toEqual(["t1", "t2", "t4"]);
  });
  it("terminadas por fecha de término desc", () => {
    expect(sortForTab(filterTab(tasks, "done", NOW), "done", NOW).map((x) => x.id)).toEqual(["t3", "t7"]);
  });
});

describe("Mis tareas del operativo", () => {
  it("secciones Vencidas → Para hoy → Sin fecha (sin vacías)", () => {
    expect(mySections(tasks, NOW).map((s) => [s.title, s.tasks.map((x) => x.id)])).toEqual([
      ["Vencidas", ["t1"]], ["Para hoy", ["t2"]], ["Sin fecha", ["t4"]],
    ]);
  });
  it("Terminadas: últimos 30 días", () => {
    expect(myRecentDone(tasks, NOW).map((x) => x.id)).toEqual(["t3", "t7"]);
    expect(myRecentDone(tasks, new Date("2027-01-20T00:00:00Z")).map((x) => x.id)).toEqual([]);
  });
});

describe("S8-01: motivo y bitácora de evidencia", () => {
  it("valida el motivo como el servidor (3–300 tras recortar, sin etiquetas)", () => {
    expect(reasonValid("")).toBe(false);
    expect(reasonValid("ab")).toBe(false);
    expect(reasonValid("  abc  ")).toBe(true);
    expect(reasonValid("x".repeat(300))).toBe(true);
    expect(reasonValid("x".repeat(301))).toBe(false);
    expect(reasonValid("<b>hola</b>")).toBe(false);
  });
  it("textos de los movimientos (sin enums ni ids)", () => {
    const base = { id: "e", at: "2026-12-18T16:40:00Z" };
    expect(movementText({ ...base, type: "EVIDENCE_REMOVED", actorName: "Luis Pérez", byAuthor: true })?.title)
      .toBe("Evidencia retirada por su autor, Luis Pérez");
    const r = movementText({ ...base, type: "EVIDENCE_REMOVED", actorName: "Ana Ruiz", reason: "Foto de otro condominio", byAuthor: false });
    expect(r).toMatchObject({ title: "Evidencia retirada por Ana Ruiz", body: "Motivo: Foto de otro condominio", tone: "warning" });
    expect(movementText({ ...base, type: "EVIDENCE_PHASE_CHANGED", actorName: null, fromPhase: null, toPhase: "BEFORE" })?.title)
      .toBe("Personal de la administración movió una foto de Otros archivos a Antes");
    expect(movementText({ ...base, type: "OTRO" })).toBeNull();
  });
});

describe("S10-04 (ARQ-48): actividad al cambiar el supervisor", () => {
  it("ASSIGNEE_CLEARED se lee en español", () => {
    const { movementText } = require("../logic");
    const r = movementText({ id: "e", type: "ASSIGNEE_CLEARED", at: "2026-12-22T20:00:00Z", actorName: "Ana Ruiz" });
    expect(r?.title).toBe("Ana Ruiz cambió el supervisor del condominio");
    expect(r?.body).toBe("La tarea quedó sin asignar.");
  });
});
