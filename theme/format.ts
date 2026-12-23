/**
 * Formato es-MX compartido (S3-02/S3-06, A2 y A3 de Arquitectura).
 *
 * Fechas: la API manda instantes ISO-8601 UTC ("2026-12-20T06:00:00Z") o fechas sin hora ("2026-12-20").
 * Todo se muestra en America/Mexico_City. México no tiene horario de verano desde 2022, así que CDMX es
 * UTC−6 fijo: se convierte con aritmética (no depende de la zona del dispositivo ni del soporte de Intl).
 * Bug U4: `new Date("2026-12-20")` es medianoche UTC y en CDMX se mostraba 19 dic; por eso las fechas sin
 * hora se leen con `parseDateOnly` (00:00 CDMX de ese día).
 *
 * Enums: la traducción vive SOLO aquí (chargeStatusLabel, reconciliationLabel, paymentMethodLabel).
 */
import { FeedbackTone, StatusMap, chargeStatus, paymentMethodLabels as METHOD_LABELS, reconciliationStatus, taskStatus } from "./tokens";

export const BUSINESS_TZ = "America/Mexico_City";
const CDMX_OFFSET_MS = -6 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MONTHS_LONG = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

type DateInput = string | Date | null | undefined;

/** "YYYY-MM-DD" → instante de las 00:00 CDMX de ese día; instante ISO → Date; inválido → null. */
export function parseDateOnly(s: DateInput): Date | null {
  if (!s) return null;
  if (s instanceof Date) return isNaN(s.getTime()) ? null : s;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (m) return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - CDMX_OFFSET_MS);
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

/** Día calendario en CDMX de un instante. */
export function cdmxDay(d: Date): { year: number; month: number; day: number } {
  const local = new Date(d.getTime() + CDMX_OFFSET_MS);
  return { year: local.getUTCFullYear(), month: local.getUTCMonth(), day: local.getUTCDate() };
}

/** "20 dic 2026" (o "—" si no hay fecha). */
export function formatDate(s: DateInput): string {
  const d = parseDateOnly(s);
  if (!d) return "—";
  const p = cdmxDay(d);
  return `${p.day} ${MONTHS[p.month]} ${p.year}`;
}

/** "20 dic 2026, 10:42" (hora de CDMX, 24 h). */
export function formatDateTime(s: DateInput): string {
  const d = parseDateOnly(s);
  if (!d) return "—";
  const local = new Date(d.getTime() + CDMX_OFFSET_MS);
  const hh = String(local.getUTCHours()).padStart(2, "0");
  const mm = String(local.getUTCMinutes()).padStart(2, "0");
  return `${formatDate(d)}, ${hh}:${mm}`;
}

/** "diciembre" (nombre del mes en CDMX). */
export function monthName(s: DateInput): string {
  const d = parseDateOnly(s);
  return d ? MONTHS_LONG[cdmxDay(d).month] : "";
}

/** Días calendario (CDMX) entre hoy y la fecha: 0 hoy, 1 mañana, negativo si ya pasó. */
export function daysUntil(s: DateInput, now: Date = new Date()): number | null {
  const d = parseDateOnly(s);
  if (!d) return null;
  const a = cdmxDay(d);
  const b = cdmxDay(now);
  return Math.round((Date.UTC(a.year, a.month, a.day) - Date.UTC(b.year, b.month, b.day)) / DAY_MS);
}

/** "vence hoy" / "vence mañana" / "vence en 5 días" / "venció hace 3 días". */
export function relativeDue(s: DateInput, now: Date = new Date()): string {
  const days = daysUntil(s, now);
  if (days === null) return "";
  if (days === 0) return "vence hoy";
  if (days === 1) return "vence mañana";
  if (days > 1) return `vence en ${days} días`;
  const n = Math.abs(days);
  return `venció hace ${n} día${n === 1 ? "" : "s"}`;
}

/** Acepta número o string decimal de la API ("1800.00"). */
export function toNumber(v: unknown): number {
  if (typeof v === "number") return isFinite(v) ? v : 0;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return isFinite(n) ? n : 0;
  }
  return 0;
}

/** "$1,800.00" (2 decimales en dinero; 0 solo en KPIs agregados). Determinista, sin depender de Intl. */
export function formatMoney(n: unknown, opts: { decimals?: 0 | 2 } = {}): string {
  const decimals = opts.decimals ?? 2;
  const v = toNumber(n);
  const neg = v < 0;
  const fixed = Math.abs(v).toFixed(decimals);
  const [int, frac] = fixed.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}$${grouped}${frac ? `.${frac}` : ""}`;
}

/** Fallback neutro para enums desconocidos: nunca se muestra el valor crudo del backend. */
export function chargeStatusLabel(status?: string | null): string {
  return (status && (chargeStatus as Record<string, { label: string }>)[status]?.label) || "Sin estado";
}

export function reconciliationLabel(status?: string | null): string {
  return (status && (reconciliationStatus as Record<string, { label: string }>)[status]?.label) || "Sin estado";
}

/** S7 (§D7.2): "Pendiente", "En curso"…; desconocido → "Sin estado" (nunca el enum). */
export function taskStatusLabel(status?: string | null): string {
  return (status && (taskStatus as Record<string, { label: string }>)[status]?.label) || "Sin estado";
}

/** S9-05: categoría de egreso traducida ("Servicios", "Nómina"…). OTHER o desconocida → "Otros" (nunca el enum). */
const EXPENSE_CATEGORY_LABELS: Record<string, string> = {
  SERVICES: "Servicios", SUPPLIERS: "Proveedores", PAYROLL: "Nómina", MAINTENANCE: "Mantenimiento", INSURANCE: "Seguros", OTHER: "Otros",
};
export function expenseCategoryLabel(category?: string | null): string {
  return (category && EXPENSE_CATEGORY_LABELS[category]) || "Otros";
}

export function paymentMethodLabel(method?: string | null): string {
  return (method && METHOD_LABELS[method]) || "Otro";
}

/** CLABE agrupada para lectura: "0121 8000 1234 5678 99". */
export function formatClabeGroups(clabe?: string | null): string {
  const digits = (clabe ?? "").replace(/\D/g, "");
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
}

/** Saludo: primer nombre de `name`; nunca el prefijo del correo (U8). "" si no hay nombre. */
export function greetingName(me?: { name?: string | null } | null): string {
  const n = me?.name?.trim();
  return n ? n.split(/\s+/)[0] : "";
}

/** Iniciales para avatar ("Ana López" → "AL"). */
export function initials(name?: string | null): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "U";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] ?? "" : "")).toUpperCase();
}

/** "hace 2 horas" / "hace 3 días" / fecha si pasó más de una semana. */
export function timeAgo(s: DateInput, now: Date = new Date()): string {
  const d = parseDateOnly(s);
  if (!d) return "";
  const mins = Math.floor((now.getTime() - d.getTime()) / 60_000);
  if (mins < 1) return "hace un momento";
  if (mins < 60) return `hace ${mins} ${mins === 1 ? "minuto" : "minutos"}`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `hace ${hours} ${hours === 1 ? "hora" : "horas"}`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `hace ${days} ${days === 1 ? "día" : "días"}`;
  return formatDate(d);
}

/** UI-USUARIOS (§B3.2): rol de una persona en español; desconocido → "Sin rol" (nunca el enum). */
const ROLE_LABELS: Record<string, string> = {
  ADMINISTRADOR: "Administrador", SUPERVISOR: "Supervisor", OPERATIVO: "Operativo", CONDOMINO: "Condómino", SUPERADMIN: "Soporte condomina",
};
export function roleLabel(role?: string | null): string {
  return (role && ROLE_LABELS[role]) || "Sin rol";
}

/** UI-USUARIOS (§B3.2): estado de acceso en español; desconocido → "Sin estado". */
const USER_STATUS_LABELS: Record<string, string> = { ACTIVE: "Activo", SUSPENDED: "Suspendido", ARCHIVED: "Desactivado" };
export function userStatusLabel(status?: string | null): string {
  return (status && USER_STATUS_LABELS[status]) || "Sin estado";
}

/** S12-03 (Diseño §2.1): estado de acceso de la invitación en español; ACTIVE o desconocido → null (va el de siempre). */
const ACCESS_STATE_LABELS: Record<string, string> = { INVITED: "Invitación pendiente", INVITE_EXPIRED: "Invitación vencida" };
export function accessStateLabel(state?: string | null): string | null {
  return (state && ACCESS_STATE_LABELS[state]) || null;
}

/**
 * UI-PERSONAL (§3.4): etiqueta, tono e ícono de un estado según su mapa. Desconocido → "Sin estado" neutro (nunca el
 * enum). `null` → ese estado no lleva badge.
 */
export function statusInfo(status: string | null | undefined, map: StatusMap): { label: string; tone: FeedbackTone; icon: string } | null {
  if (status && Object.prototype.hasOwnProperty.call(map, status)) return map[status];
  return { label: "Sin estado", tone: "neutral", icon: "help-circle-outline" };
}
