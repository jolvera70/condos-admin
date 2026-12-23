/** UI-PERSONAL (ui-op-cond.md §3.4): mapas de estado y "Sin estado" para valores desconocidos. */
import { statusInfo } from "../format";
import { amenityStatus, announcementStatus, chargeStatus, expenseStatus, incidentStatus, reservationStatus, taskStatus, unitStatus, type StatusMap } from "../tokens";

describe("statusInfo", () => {
  it("traduce cada estado con etiqueta, tono e ícono", () => {
    expect(statusInfo("ACTIVE", unitStatus)).toEqual({ label: "Activa", tone: "success", icon: "checkmark-circle" });
    expect(statusInfo("INACTIVE", unitStatus)?.label).toBe("Dada de baja");
    expect(statusInfo("INACTIVE", amenityStatus)?.label).toBe("Desactivada");
    expect(statusInfo("ARCHIVED", announcementStatus)?.label).toBe("Archivado");
    expect(statusInfo("CANCELLED", expenseStatus)?.label).toBe("Cancelado");
    expect(statusInfo("CONFIRMED", reservationStatus)?.label).toBe("Confirmada");
    expect(statusInfo("PAST", reservationStatus)?.label).toBe("Realizada");
    expect(statusInfo("IN_PROGRESS", incidentStatus)?.label).toBe("En atención");
    expect(statusInfo("OVERDUE", chargeStatus as StatusMap)?.label).toBe("Vencido");
    expect(statusInfo("IN_PROGRESS", taskStatus as unknown as StatusMap)?.label).toBe("En curso");
  });
  it("un valor desconocido o vacío es 'Sin estado' neutro, nunca el enum", () => {
    for (const v of ["WHATEVER", "", null, undefined, "toString", "__proto__"]) {
      expect(statusInfo(v as any, unitStatus)).toEqual({ label: "Sin estado", tone: "neutral", icon: "help-circle-outline" });
    }
  });
  it("los estados vigentes de comunicados y egresos no llevan badge", () => {
    expect(statusInfo("ACTIVE", announcementStatus)).toBeNull();
    expect(statusInfo("ACTIVE", expenseStatus)).toBeNull();
  });
  it("ninguna etiqueta es un enum", () => {
    for (const m of [unitStatus, amenityStatus, announcementStatus, expenseStatus, reservationStatus, incidentStatus]) {
      for (const v of Object.values(m)) if (v) expect(v.label).not.toMatch(/^[A-Z_]+$/);
    }
  });
});
