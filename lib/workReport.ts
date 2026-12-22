// lib/workReport.ts — S8-03 (§D8.2): contrato del reporte de trabajo (BE-8.5) y reglas puras del periodo.
// Sin React: lo prueba lib/__tests__/workReport.test.ts en las tres zonas horarias.
import { cdmxDay } from "@/theme";

const MONTHS_LONG = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export type ReportPhoto = { id: string; key: string; contentType: string };
export type WorkReportDto = {
  board: { id: string; name: string };
  from: string;
  to: string;
  generatedAt: string;
  generatedByName: string;
  summary: { done: number; inProgress: number; open: number; overdue: number; avgCloseDays: number | null; doneWithBeforeAfter: number };
  done: Array<{
    id: string; title: string; description?: string | null; assigneeName?: string | null; createdAt?: string | null;
    completedAt?: string | null; closeDays?: number | null; before: ReportPhoto[]; after: ReportPhoto[]; extraPhotos: number;
  }>;
  pending: Array<{ id: string; title: string; status: string; assigneeName?: string | null; dueDate?: string | null; overdue: boolean; daysOverdue: number }>;
  truncated: boolean;
};

export type PeriodOption = { value: string; label: string; from: string; to: string };
export const CUSTOM = "custom";

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m0: number, d: number) => `${y}-${pad(m0 + 1)}-${pad(d)}`;
const lastDay = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();

/** Hoy (CDMX) como "YYYY-MM-DD". */
export function todayIso(now: Date = new Date()): string {
  const t = cdmxDay(now);
  return iso(t.year, t.month, t.day);
}

/** Los últimos `n` meses (el actual primero): "diciembre 2026" → 2026-12-01 … 2026-12-31. */
export function lastMonths(now: Date = new Date(), n = 12): PeriodOption[] {
  const t = cdmxDay(now);
  const out: PeriodOption[] = [];
  for (let i = 0; i < n; i++) {
    const m = (t.month - i + 1200) % 12;
    const y = t.year - Math.floor((i - t.month + 11) / 12);
    out.push({ value: `${y}-${pad(m + 1)}`, label: `${MONTHS_LONG[m]} ${y}`, from: iso(y, m, 1), to: iso(y, m, lastDay(y, m)) });
  }
  return out;
}

const DAY_MS = 86_400_000;
const parse = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(`${s}T00:00:00Z`) : NaN);

/** Valida un rango elegido a mano; null = válido. */
export function periodError(from: string, to: string, now: Date = new Date()): string | null {
  const a = parse(from), b = parse(to);
  if (isNaN(a) || isNaN(b)) return "Elige la fecha inicial y la final.";
  if (b < a) return "La fecha final debe ser igual o posterior a la inicial.";
  if (b > parse(todayIso(now))) return "No se puede reportar un periodo futuro.";
  if ((b - a) / DAY_MS + 1 > 366) return "Elige un periodo de hasta un año.";
  return null;
}

/** Etiqueta del periodo para los textos ("diciembre 2026" o "1 al 5 de diciembre de 2026"). */
export function periodLabel(from: string, to: string): string {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  if (fd === 1 && fy === ty && fm === tm && td === lastDay(ty, tm - 1)) return `${MONTHS_LONG[fm - 1]} ${fy}`;
  if (from === to) return `${fd} de ${MONTHS_LONG[fm - 1]} de ${fy}`;
  if (fy !== ty) return `${fd} de ${MONTHS_LONG[fm - 1]} de ${fy} al ${td} de ${MONTHS_LONG[tm - 1]} de ${ty}`;
  if (fm !== tm) return `${fd} de ${MONTHS_LONG[fm - 1]} al ${td} de ${MONTHS_LONG[tm - 1]} de ${ty}`;
  return `${fd} al ${td} de ${MONTHS_LONG[tm - 1]} de ${ty}`;
}

/** "3.2 días" / "Menos de 1 día" / "—". */
export function avgDays(v: number | null | undefined): string {
  if (v == null) return "—";
  if (v < 1) return "Menos de 1 día";
  return `${v.toFixed(1)} días`;
}

/** "4 días" / "1 día" / "menos de 1 día" para la meta de una tarea. */
export function closeDaysText(v: number | null | undefined): string {
  if (v == null) return "";
  if (v < 1) return "menos de 1 día";
  const n = Math.round(v);
  return n === 1 ? "1 día" : `${n} días`;
}

/** Mismo nombre de archivo que el servidor (el Content-Disposition no se expone por CORS). */
export function reportFileName(boardName: string, from: string, to: string): string {
  const slug = (boardName || "condominio").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 60).replace(/-$/, "") || "condominio";
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  const whole = fd === 1 && fy === ty && fm === tm && td === lastDay(ty, tm - 1);
  return `reporte-trabajo-${slug}-${whole ? from.slice(0, 7) : `${from}_${to}`}.pdf`;
}

/** Sentencia bajo los KPIs. */
export function doneSentence(done: number, withBoth: number): string {
  return `${done === 1 ? "Se terminó 1 tarea" : `Se terminaron ${done} tareas`}; ${withBoth} con fotos del antes y del después.`;
}

/**
 * S9-02 (ARQ-58 / S8-REV-05): el KPI "Pendientes" cuenta las tareas sin iniciar (OPEN); su pie cuenta las vencidas
 * de ESAS mismas (las en curso vencidas se ven en la lista "Pendientes al…" con su estado). Igual que el PDF.
 */
export function pendingOverdueCaption(pending: Array<{ status: string; overdue: boolean }> | null | undefined): string {
  const k = (pending ?? []).filter((p) => p.overdue && p.status === "OPEN").length;
  return k === 0 ? "Ninguna vencida" : k === 1 ? "1 vencida" : `${k} vencidas`;
}

/** S9-02 (ARQ-54): mensaje del Toast al fallar "Descargar PDF" según el estado HTTP. */
export function pdfErrorMessage(status?: number): string {
  if (status === 429) return "Ya se están generando otros reportes de tu empresa. Inténtalo de nuevo en un minuto.";
  if (status === 403) return "No tienes acceso a este condominio.";
  return "No pudimos generar el PDF. Inténtalo de nuevo.";
}
