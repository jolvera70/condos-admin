// lib/amenities.ts — UI-PERSONAL V-4 (ui-op-cond.md): reglas puras de Áreas comunes y reservaciones. Fechas de
// negocio "YYYY-MM-DD" en CDMX (todayCdmx); rango máximo de 92 días (el servidor no tiene tope, OC-BL-5).

export type BlockedDate = { date: string; reason?: string | null };
export type RecurringBlock = { anchorDate: string; intervalWeeks: number; until?: string | null; reason?: string | null };
export type AmenityDto = {
  id: string; name?: string | null; description?: string | null; notes?: string | null; status?: string | null;
  openTime?: string | null; closeTime?: string | null; slotDurationMinutes?: number | null;
  maxPeoplePerReservation?: number | null; maxReservationsPerUnitPerDay?: number | null; maxReservationsPerDay?: number | null;
  advanceBookingDays?: number | null; blockedDates?: BlockedDate[] | null; recurringBlocks?: RecurringBlock[] | null;
};
export type ReservationDto = {
  id: string; amenityId?: string | null; unitId?: string | null; date?: string | null; startTime?: string | null; endTime?: string | null;
  peopleCount?: number | null; note?: string | null; status?: string | null;
};

export const MAX_RANGE_DAYS = 92;

export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n)); // aritmética de calendario en UTC: no depende de la zona del dispositivo
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
}
export function daysBetween(from: string, to: string): number {
  const p = (s: string) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((p(to) - p(from)) / 86_400_000);
}

export type PeriodKind = "today" | "next7" | "month" | "custom" | "next30";
/** Rango de fechas del filtro "Periodo" o el error que impide pedirlo. */
export function reservationRange(kind: PeriodKind, today: string, custom?: { from: string; to: string }): { from: string; to: string } | { error: string } {
  if (kind === "today") return { from: today, to: today };
  if (kind === "next7") return { from: today, to: addDays(today, 6) };
  if (kind === "next30") return { from: today, to: addDays(today, 29) };
  if (kind === "month") {
    const [y, m] = today.split("-").map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { from: `${today.slice(0, 7)}-01`, to: `${today.slice(0, 7)}-${String(last).padStart(2, "0")}` };
  }
  const from = custom?.from ?? "";
  const to = custom?.to ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return { error: "Elige las dos fechas." };
  if (to < from) return { error: "La fecha final debe ser igual o posterior a la inicial." };
  if (daysBetween(from, to) + 1 > MAX_RANGE_DAYS) return { error: "Elige un periodo de hasta 3 meses." };
  return { from, to };
}

/** CONFIRMED con fecha anterior a hoy → PAST ("Realizada"). */
export function reservationDisplayStatus(r: ReservationDto, today: string): string {
  if (r.status === "CONFIRMED" && r.date && r.date < today) return "PAST";
  return String(r.status ?? "");
}
export const canCancelReservation = (r: ReservationDto, today: string) => r.status === "CONFIRMED" && !!r.date && r.date >= today;

export function sortReservations<T extends ReservationDto>(list: T[]): T[] {
  return [...list].sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "") || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
}

export function durationLabel(min?: number | null): string {
  if (!min) return "";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h && m ? `${h} h ${m}` : h ? `${h} h` : `${m} min`;
}
export const SLOT_OPTIONS = [30, 60, 90, 120, 180, 240].map((v) => ({ value: String(v), label: durationLabel(v) }));

/** Reglas del área como texto corto con ícono (Badges). */
export function amenityRules(a: AmenityDto): { icon: string; label: string }[] {
  const r: { icon: string; label: string }[] = [];
  r.push(a.openTime && a.closeTime
    ? { icon: "time-outline", label: `${a.openTime}–${a.closeTime}${a.slotDurationMinutes ? ` · bloques de ${durationLabel(a.slotDurationMinutes)}` : ""}` }
    : { icon: "time-outline", label: "Sin horario definido" });
  if (a.maxPeoplePerReservation) r.push({ icon: "people-outline", label: `Hasta ${a.maxPeoplePerReservation} personas` });
  if (a.maxReservationsPerUnitPerDay) r.push({ icon: "repeat-outline", label: `${a.maxReservationsPerUnitPerDay} por unidad al día` });
  if (a.maxReservationsPerDay) r.push({ icon: "layers-outline", label: `Cupo de ${a.maxReservationsPerDay} al día` });
  if (a.advanceBookingDays) r.push({ icon: "calendar-outline", label: `Hasta ${a.advanceBookingDays} días antes` });
  const blocked = a.blockedDates?.length ?? 0;
  if (blocked) r.push({ icon: "ban-outline", label: `${blocked} ${blocked === 1 ? "fecha bloqueada" : "fechas bloqueadas"}` });
  if (a.recurringBlocks?.length) r.push({ icon: "ban-outline", label: a.recurringBlocks.length === 1 ? "1 bloqueo que se repite" : `${a.recurringBlocks.length} bloqueos que se repiten` });
  return r;
}

/* ------------------------------ formulario ------------------------------ */

export type AmenityForm = {
  name: string; description: string; notes: string; openTime: string; closeTime: string; slot: string;
  maxPeople: string; perUnit: string; perDay: string; advance: string;
  blockedDates: { date: string; reason: string }[];
  recurring: { anchorDate: string; intervalWeeks: string; until: string; reason: string } | null;
  /** Bloqueos que se repiten además del primero: el formulario edita uno y conserva los demás tal cual. */
  recurringRest: RecurringBlock[];
};
export const emptyAmenityForm = (): AmenityForm => ({
  name: "", description: "", notes: "", openTime: "", closeTime: "", slot: "60", maxPeople: "", perUnit: "1", perDay: "", advance: "",
  blockedDates: [], recurring: null, recurringRest: [],
});
export function amenityToForm(a: AmenityDto): AmenityForm {
  const s = (n?: number | null) => (n != null ? String(n) : "");
  const rb = a.recurringBlocks?.[0];
  return {
    name: a.name ?? "", description: a.description ?? "", notes: a.notes ?? "", openTime: a.openTime ?? "", closeTime: a.closeTime ?? "",
    slot: s(a.slotDurationMinutes) || "60", maxPeople: s(a.maxPeoplePerReservation), perUnit: s(a.maxReservationsPerUnitPerDay),
    perDay: s(a.maxReservationsPerDay), advance: s(a.advanceBookingDays),
    blockedDates: (a.blockedDates ?? []).map((b) => ({ date: b.date, reason: b.reason ?? "" })),
    recurring: rb ? { anchorDate: rb.anchorDate, intervalWeeks: String(rb.intervalWeeks || 1), until: rb.until ?? "", reason: rb.reason ?? "" } : null,
    recurringRest: (a.recurringBlocks ?? []).slice(1),
  };
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const INT = /^[1-9]\d*$/;
export type AmenityProblems = Partial<Record<"name" | "description" | "notes" | "openTime" | "closeTime" | "maxPeople" | "perUnit" | "perDay" | "advance" | "blocked" | "recurring", string>>;

export function amenityProblems(f: AmenityForm): AmenityProblems {
  const p: AmenityProblems = {};
  const name = f.name.trim();
  if (!name) p.name = "Escribe el nombre del área.";
  else if (name.length > 60) p.name = "Usa 60 caracteres o menos.";
  if (f.description.length > 300) p.description = "Usa 300 caracteres o menos.";
  const o = f.openTime.trim();
  const c = f.closeTime.trim();
  if (o && !HHMM.test(o)) p.openTime = "Escribe una hora válida (HH:MM).";
  if (c && !HHMM.test(c)) p.closeTime = "Escribe una hora válida (HH:MM).";
  if (!p.openTime && !p.closeTime) {
    if ((o && !c) || (!o && c)) p[o ? "closeTime" : "openTime"] = "Escribe una hora válida (HH:MM).";
    else if (o && c && c <= o) p.closeTime = "La hora de cierre debe ser posterior a la de apertura.";
  }
  for (const k of ["maxPeople", "perUnit", "perDay", "advance"] as const) {
    if (f[k].trim() && !INT.test(f[k].trim())) p[k] = "Escribe un número entero mayor que 0.";
  }
  if (f.blockedDates.some((b) => !/^\d{4}-\d{2}-\d{2}$/.test(b.date))) p.blocked = "Elige la fecha de cada bloqueo.";
  if (f.recurring) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.recurring.anchorDate)) p.recurring = "Elige la fecha de inicio del bloqueo.";
    else if (f.recurring.until && f.recurring.until < f.recurring.anchorDate) p.recurring = "La fecha final debe ser igual o posterior a la inicial.";
  }
  return p;
}

const int = (s: string) => (s.trim() ? Number(s.trim()) : undefined);
/** Cuerpo de POST /board/boards/{id}/amenities y PUT /board/amenities/{id} (mismo contrato que ya se usaba). */
export function amenityPayload(f: AmenityForm) {
  return {
    name: f.name.trim(),
    description: f.description.trim() || undefined,
    notes: f.notes.trim() || undefined,
    openTime: f.openTime.trim() || undefined,
    closeTime: f.closeTime.trim() || undefined,
    slotDurationMinutes: f.openTime.trim() && f.closeTime.trim() ? int(f.slot) : undefined,
    maxPeoplePerReservation: int(f.maxPeople),
    maxReservationsPerUnitPerDay: int(f.perUnit),
    maxReservationsPerDay: int(f.perDay),
    advanceBookingDays: int(f.advance),
    blockedDates: f.blockedDates.length ? f.blockedDates.map((b) => ({ date: b.date, reason: b.reason.trim() || undefined })) : undefined,
    recurringBlocks: f.recurring || f.recurringRest.length ? [
      ...(f.recurring ? [{
        anchorDate: f.recurring.anchorDate, intervalWeeks: Number(f.recurring.intervalWeeks) || 1,
        until: f.recurring.until || undefined, reason: f.recurring.reason.trim() || undefined,
      }] : []),
      ...f.recurringRest.map((r) => ({ anchorDate: r.anchorDate, intervalWeeks: r.intervalWeeks, until: r.until || undefined, reason: r.reason || undefined })),
    ] : undefined,
  };
}
