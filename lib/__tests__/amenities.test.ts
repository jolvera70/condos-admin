/** UI-PERSONAL V-4: periodos de reservaciones (CDMX, tope de 92 días), estado derivado y validación del área. */
import { todayCdmx } from "../../components/tasks/logic";
import { amenityPayload, amenityProblems, amenityRules, canCancelReservation, emptyAmenityForm, reservationDisplayStatus, reservationRange } from "../amenities";

describe("reservationRange", () => {
  const today = todayCdmx(new Date("2026-12-23T02:00:00Z")); // 22 dic 2026 20:00 CDMX
  it("hoy en CDMX aunque en UTC ya sea mañana", () => {
    expect(today).toBe("2026-12-22");
    expect(reservationRange("today", today)).toEqual({ from: "2026-12-22", to: "2026-12-22" });
  });
  it("próximos 7 días, este mes y 30 días", () => {
    expect(reservationRange("next7", today)).toEqual({ from: "2026-12-22", to: "2026-12-28" });
    expect(reservationRange("month", today)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(reservationRange("month", "2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(reservationRange("next30", today)).toEqual({ from: "2026-12-22", to: "2027-01-20" });
  });
  it("personalizado: orden y tope de 92 días", () => {
    expect(reservationRange("custom", today, { from: "2026-12-10", to: "2026-12-01" })).toEqual({ error: "La fecha final debe ser igual o posterior a la inicial." });
    expect(reservationRange("custom", today, { from: "2026-12-01", to: "2027-03-02" })).toEqual({ from: "2026-12-01", to: "2027-03-02" }); // 92 días
    expect(reservationRange("custom", today, { from: "2026-12-01", to: "2027-03-03" })).toEqual({ error: "Elige un periodo de hasta 3 meses." });
  });
});
describe("estado de una reservación", () => {
  it("confirmada pasada es 'Realizada' y solo se cancelan las confirmadas de hoy en adelante", () => {
    expect(reservationDisplayStatus({ id: "1", status: "CONFIRMED", date: "2026-12-21" }, "2026-12-22")).toBe("PAST");
    expect(reservationDisplayStatus({ id: "1", status: "CONFIRMED", date: "2026-12-22" }, "2026-12-22")).toBe("CONFIRMED");
    expect(canCancelReservation({ id: "1", status: "CONFIRMED", date: "2026-12-22" }, "2026-12-22")).toBe(true);
    expect(canCancelReservation({ id: "1", status: "CANCELLED", date: "2026-12-23" }, "2026-12-22")).toBe(false);
    expect(canCancelReservation({ id: "1", status: "CONFIRMED", date: "2026-12-21" }, "2026-12-22")).toBe(false);
  });
});
describe("formulario del área", () => {
  const f = { ...emptyAmenityForm(), name: "Alberca" };
  it("horas inválidas, cierre antes de apertura y enteros", () => {
    expect(amenityProblems(f)).toEqual({});
    expect(amenityProblems({ ...f, openTime: "25:00", closeTime: "20:00" }).openTime).toBe("Escribe una hora válida (HH:MM).");
    expect(amenityProblems({ ...f, openTime: "20:00", closeTime: "08:00" }).closeTime).toBe("La hora de cierre debe ser posterior a la de apertura.");
    expect(amenityProblems({ ...f, maxPeople: "0" }).maxPeople).toBe("Escribe un número entero mayor que 0.");
    expect(amenityProblems({ ...f, name: " " }).name).toBe("Escribe el nombre del área.");
  });
  it("payload sin campos vacíos y reglas legibles", () => {
    expect(amenityPayload({ ...f, openTime: "08:00", closeTime: "20:00", maxPeople: "10" })).toEqual({
      name: "Alberca", openTime: "08:00", closeTime: "20:00", slotDurationMinutes: 60, maxPeoplePerReservation: 10, maxReservationsPerUnitPerDay: 1,
    });
    expect(amenityRules({ id: "a", openTime: "08:00", closeTime: "20:00", slotDurationMinutes: 90, maxReservationsPerUnitPerDay: 1, blockedDates: [{ date: "2026-12-25" }] }).map((r) => r.label))
      .toEqual(["08:00–20:00 · bloques de 1 h 30", "1 por unidad al día", "1 fecha bloqueada"]);
    expect(amenityRules({ id: "b" })[0].label).toBe("Sin horario definido");
  });
});

/* UI-CONDOMINO CO-2: reservar como condómino. */
import { dayLabel, maxBookingDate, reservationProblems, reservationSaveError, slotEnd, splitMyReservations, timeRangeLabel } from "../amenities";

describe("CO-2 reservar", () => {
  const today = todayCdmx(new Date("2026-12-23T03:00:00Z")); // 22 dic 2026 21:00 CDMX
  it("mínimo hoy en CDMX y máximo según la anticipación", () => {
    expect(today).toBe("2026-12-22");
    expect(maxBookingDate(today, 30)).toBe("2027-01-21");
    expect(maxBookingDate(today, null)).toBeUndefined();
  });
  it("horario, fecha larga y rango", () => {
    expect(slotEnd("10:00", 60)).toBe("11:00");
    expect(slotEnd("23:30", 60)).toBe("24:00");
    expect(slotEnd("10:00", null)).toBeNull();
    expect(dayLabel("2026-12-28")).toBe("lun 28 dic 2026");
    expect(dayLabel("x")).toBe("—");
    expect(timeRangeLabel("10:00", "11:00")).toBe("10:00–11:00");
    expect(timeRangeLabel(null, null)).toBe("Todo el día");
  });
  it("validación del Dialog", () => {
    const a = { advanceBookingDays: 30, maxPeoplePerReservation: 10 };
    const ok = { date: "2026-12-22", startTime: "10:00", people: "4", note: "" };
    expect(reservationProblems(ok, a, today, ["10:00"])).toEqual({});
    expect(reservationProblems({ ...ok, date: "2026-12-21" }, a, today, []).date).toBe("Elige una fecha de hoy en adelante.");
    expect(reservationProblems({ ...ok, date: "2027-01-22" }, a, today, []).date).toBe("Solo puedes reservar con hasta 30 días de anticipación.");
    expect(reservationProblems({ ...ok, startTime: "" }, a, today, ["10:00"]).startTime).toBe("Elige un horario.");
    expect(reservationProblems({ ...ok, startTime: "" }, a, today, []).startTime).toBeUndefined();
    expect(reservationProblems({ ...ok, people: "11" }, a, today, []).people).toBe("El máximo es 10 personas.");
    expect(reservationProblems({ ...ok, people: "0" }, a, today, []).people).toMatch(/1 o más/);
    expect(reservationProblems({ ...ok, note: "x".repeat(201) }, a, today, []).note).toBe("Máximo 200 caracteres.");
  });
  it("mis reservas de una sola unidad: próximas y anteriores/canceladas", () => {
    const list = [
      { id: "r1", unitId: "u1", date: "2026-12-28", startTime: "10:00", status: "CONFIRMED" },
      { id: "r0", unitId: "u1", date: "2026-12-22", startTime: "18:00", status: "CONFIRMED" },
      { id: "r2", unitId: "u1", date: "2026-12-10", status: "CONFIRMED" },
      { id: "r3", unitId: "u1", date: "2026-12-30", status: "CANCELLED" },
      { id: "r9", unitId: "u2", date: "2026-12-29", status: "CONFIRMED" },
    ];
    const s = splitMyReservations(list, "u1", today);
    expect(s.upcoming.map((r) => r.id)).toEqual(["r0", "r1"]);
    expect(s.past.map((r) => r.id)).toEqual(["r3", "r2"]);
  });
  it("errores propios", () => {
    expect(reservationSaveError(409)).toMatch(/ya no está disponible/);
    expect(reservationSaveError(500)).toMatch(/No pudimos guardar/);
  });
});
