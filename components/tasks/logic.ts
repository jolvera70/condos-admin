// components/tasks/logic.ts — S7: reglas puras del flujo de tareas (vencimiento, KPIs, pestañas, orden y
// secciones). Sin React: las prueba `components/tasks/__tests__/logic.test.ts` en las tres zonas horarias.
import { cdmxDay, daysUntil, parseDateOnly } from "@/theme";
import type { TaskDto, TaskEventDto } from "./api";

const ACTIVE = new Set(["OPEN", "IN_PROGRESS"]);
export const isActive = (t: Pick<TaskDto, "status">) => ACTIVE.has(String(t.status));

/** Días (CDMX) hasta la fecha límite, solo para tareas activas con fecha; si no, null. */
export function dueDays(t: Pick<TaskDto, "status" | "dueDate">, now: Date = new Date()): number | null {
  if (!isActive(t) || !t.dueDate) return null;
  return daysUntil(t.dueDate, now);
}

export function isOverdue(t: Pick<TaskDto, "status" | "dueDate">, now: Date = new Date()): boolean {
  const d = dueDays(t, now);
  return d !== null && d < 0;
}

/** Fecha de término: completedAt (BE-4) y, de respaldo, updatedAt. */
export function doneAt(t: Pick<TaskDto, "completedAt" | "updatedAt">): string | null {
  return t.completedAt || t.updatedAt || null;
}

export type TaskKpis = { open: number; inProgress: number; overdue: number; doneThisMonth: number; doneTotal: number };

export function taskKpis(tasks: TaskDto[], now: Date = new Date()): TaskKpis {
  const nowDay = cdmxDay(now);
  let open = 0, inProgress = 0, overdue = 0, doneThisMonth = 0, doneTotal = 0;
  for (const t of tasks) {
    if (t.status === "OPEN") open++;
    if (t.status === "IN_PROGRESS") inProgress++;
    if (isOverdue(t, now)) overdue++;
    if (t.status === "DONE") {
      doneTotal++;
      const d = parseDateOnly(doneAt(t));
      if (d) {
        const c = cdmxDay(d);
        if (c.year === nowDay.year && c.month === nowDay.month) doneThisMonth++;
      }
    }
  }
  return { open, inProgress, overdue, doneThisMonth, doneTotal };
}

export type AdminTab = "active" | "overdue" | "done" | "canceled" | "all";

export function filterTab(tasks: TaskDto[], tab: AdminTab, now: Date = new Date()): TaskDto[] {
  const visible = tasks.filter((t) => t.status !== "ARCHIVED");
  switch (tab) {
    case "active": return visible.filter(isActive);
    case "overdue": return visible.filter((t) => isOverdue(t, now));
    case "done": return visible.filter((t) => t.status === "DONE");
    case "canceled": return visible.filter((t) => t.status === "CANCELED");
    default: return visible;
  }
}

const time = (s?: string | null) => (s ? parseDateOnly(s)?.getTime() ?? 0 : 0);

/**
 * Orden (§D7.4): Activas/Vencidas → vencidas primero y luego por fecha límite ascendente (sin fecha al final);
 * Terminadas → término desc; el resto → creación desc.
 */
export function sortForTab(tasks: TaskDto[], tab: AdminTab, now: Date = new Date()): TaskDto[] {
  const xs = [...tasks];
  if (tab === "active" || tab === "overdue") {
    return xs.sort((a, b) => {
      const oa = isOverdue(a, now) ? 0 : 1, ob = isOverdue(b, now) ? 0 : 1;
      if (oa !== ob) return oa - ob;
      if (!a.dueDate && !b.dueDate) return time(b.createdAt) - time(a.createdAt);
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return time(a.dueDate) - time(b.dueDate);
    });
  }
  if (tab === "done") return xs.sort((a, b) => time(doneAt(b)) - time(doneAt(a)));
  return xs.sort((a, b) => time(b.createdAt) - time(a.createdAt));
}

export function matchesQuery(t: TaskDto, q: string, assigneeName: (id?: string | null) => string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return t.title.toLowerCase().includes(s) || assigneeName(t.assigneeId).toLowerCase().includes(s);
}

export type MySection = { key: "overdue" | "today" | "upcoming" | "nodate"; title: string; tasks: TaskDto[] };

/** "Por hacer" del operativo (§D7.7): Vencidas, Para hoy, Próximas, Sin fecha; dentro, primero En curso y luego por fecha. */
export function mySections(tasks: TaskDto[], now: Date = new Date()): MySection[] {
  const active = tasks.filter(isActive);
  const by = (f: (t: TaskDto) => boolean) => active.filter(f).sort((a, b) => {
    const pa = a.status === "IN_PROGRESS" ? 0 : 1, pb = b.status === "IN_PROGRESS" ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return time(a.dueDate) - time(b.dueDate);
  });
  const sections: MySection[] = [
    { key: "overdue", title: "Vencidas", tasks: by((t) => (dueDays(t, now) ?? 1) < 0) },
    { key: "today", title: "Para hoy", tasks: by((t) => dueDays(t, now) === 0) },
    { key: "upcoming", title: "Próximas", tasks: by((t) => (dueDays(t, now) ?? -1) > 0) },
    { key: "nodate", title: "Sin fecha", tasks: by((t) => !t.dueDate) },
  ];
  return sections.filter((s) => s.tasks.length > 0);
}

/** "Terminadas" del operativo: DONE de los últimos 30 días, la más reciente primero. */
export function myRecentDone(tasks: TaskDto[], now: Date = new Date()): TaskDto[] {
  const since = now.getTime() - 30 * 24 * 3600 * 1000;
  return tasks.filter((t) => t.status === "DONE" && time(doneAt(t)) >= since)
    .sort((a, b) => time(doneAt(b)) - time(doneAt(a)));
}

/** Hoy en CDMX como "YYYY-MM-DD" (mínimo del selector de fecha al crear). */
export function todayCdmx(now: Date = new Date()): string {
  const c = cdmxDay(now);
  return `${c.year}-${String(c.month + 1).padStart(2, "0")}-${String(c.day).padStart(2, "0")}`;
}

/** Fecha de un comentario (epoch ms o ISO) como Date ISO para el formato. */
export function commentDate(v?: number | string | null): string | null {
  if (v === null || v === undefined || v === "") return null;
  return typeof v === "number" ? new Date(v).toISOString() : v;
}

/* ------------------------------ S8-01: evidencia ------------------------------ */

/** Motivo para retirar evidencia: mismas reglas que el servidor (texto plano de 3 a 300 tras recortar). */
export function reasonValid(r: string): boolean {
  const t = r.trim();
  return t.length >= 3 && t.length <= 300 && !/[<>]/.test(t);
}

const PHASE_NAME = (p?: string | null) => (p === "BEFORE" ? "Antes" : p === "AFTER" ? "Después" : "Otros archivos");
/** Sustantivo de la fase para el pie del evento. */
export const phaseNoun = (p?: string | null) => (p === "BEFORE" ? "Foto del antes" : p === "AFTER" ? "Foto del después" : "Archivo");

/** Título, cuerpo y tono de un movimiento de la bitácora (§D8.1). null = tipo desconocido (no se muestra). */
export function movementText(e: TaskEventDto): { title: string; body?: string; tone: "warning" | "neutral"; kind: "removed" | "moved" } | null {
  const who = e.actorName || "Personal de la administración";
  if (e.type === "EVIDENCE_REMOVED") {
    return e.byAuthor
      ? { title: `Evidencia retirada por su autor, ${who}`, tone: "neutral", kind: "removed" }
      : { title: `Evidencia retirada por ${who}`, body: e.reason ? `Motivo: ${e.reason}` : undefined, tone: "warning", kind: "removed" };
  }
  if (e.type === "ASSIGNEE_CLEARED") { // S10-04 (ARQ-48)
    return { title: `${who} cambió el supervisor del condominio`, body: "La tarea quedó sin asignar.", tone: "neutral", kind: "moved" };
  }
  if (e.type === "EVIDENCE_PHASE_CHANGED") {
    return { title: `${who} movió una foto de ${PHASE_NAME(e.fromPhase)} a ${PHASE_NAME(e.toPhase)}`, tone: "neutral", kind: "moved" };
  }
  return null;
}
