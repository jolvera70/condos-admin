/** S8-03: reglas puras del reporte de trabajo (reloj 18 dic 2026 10:42 CDMX). Corre en 3 zonas horarias. */
import {
  avgDays, closeDaysText, doneSentence, lastMonths, pdfErrorMessage, pendingOverdueCaption, periodError, periodLabel,
  reportFileName, todayIso,
} from "../workReport";

const NOW = new Date("2026-12-18T16:42:00Z");

describe("S8-03 periodo", () => {
  it("últimos 12 meses en CDMX, el actual primero", () => {
    const m = lastMonths(NOW);
    expect(m).toHaveLength(12);
    expect(m[0]).toEqual({ value: "2026-12", label: "diciembre 2026", from: "2026-12-01", to: "2026-12-31" });
    expect(m[1].label).toBe("noviembre 2026");
    expect(m[11]).toMatchObject({ label: "enero 2026", from: "2026-01-01", to: "2026-01-31" });
    expect(lastMonths(new Date("2026-03-01T05:00:00Z"))[0].label).toBe("febrero 2026"); // aún 28 feb en CDMX
    expect(lastMonths(NOW).find((x) => x.value === "2026-02")?.to).toBe("2026-02-28");
  });
  it("hoy en CDMX", () => {
    expect(todayIso(new Date("2026-12-19T05:30:00Z"))).toBe("2026-12-18");
  });
  it("validación del rango elegido a mano", () => {
    expect(periodError("2026-12-10", "2026-12-01", NOW)).toBe("La fecha final debe ser igual o posterior a la inicial.");
    expect(periodError("2026-12-01", "2026-12-19", NOW)).toBe("No se puede reportar un periodo futuro.");
    expect(periodError("2025-01-01", "2026-12-18", NOW)).toBe("Elige un periodo de hasta un año.");
    expect(periodError("2025-12-18", "2026-12-18", NOW)).toBeNull();
    expect(periodError("", "2026-12-01", NOW)).toBe("Elige la fecha inicial y la final.");
  });
  it("etiquetas, nombre del archivo y textos", () => {
    expect(periodLabel("2026-12-01", "2026-12-31")).toBe("diciembre 2026");
    expect(periodLabel("2026-11-28", "2026-12-05")).toBe("28 de noviembre al 5 de diciembre de 2026");
    expect(periodLabel("2026-12-01", "2026-12-05")).toBe("1 al 5 de diciembre de 2026");
    expect(reportFileName("Torres del Sol", "2026-12-01", "2026-12-31")).toBe("reporte-trabajo-torres-del-sol-2026-12.pdf");
    expect(reportFileName("Árboles & Peñas", "2026-11-28", "2026-12-05")).toBe("reporte-trabajo-arboles-penas-2026-11-28_2026-12-05.pdf");
    expect(avgDays(3.24)).toBe("3.2 días");
    expect(avgDays(0.4)).toBe("Menos de 1 día");
    expect(avgDays(null)).toBe("—");
    expect(closeDaysText(4.4)).toBe("4 días");
    expect(doneSentence(1, 0)).toBe("Se terminó 1 tarea; 0 con fotos del antes y del después.");
  });
});

// S9-02 (ARQ-58 / ARQ-54)

describe("pendingOverdueCaption (KPI Pendientes = OPEN)", () => {
  it("cuenta solo las vencidas sin iniciar, igual que el número del KPI", () => {
    expect(pendingOverdueCaption([{ status: "IN_PROGRESS", overdue: true }, { status: "OPEN", overdue: false }])).toBe("Ninguna vencida");
    expect(pendingOverdueCaption([{ status: "OPEN", overdue: true }, { status: "IN_PROGRESS", overdue: true }])).toBe("1 vencida");
    expect(pendingOverdueCaption([{ status: "OPEN", overdue: true }, { status: "OPEN", overdue: true }])).toBe("2 vencidas");
    expect(pendingOverdueCaption(null)).toBe("Ninguna vencida");
  });
});

describe("pdfErrorMessage", () => {
  it("429 explica que hay otros reportes generándose", () => {
    expect(pdfErrorMessage(429)).toMatch(/otros reportes/);
    expect(pdfErrorMessage(500)).toBe("No pudimos generar el PDF. Inténtalo de nuevo.");
    expect(pdfErrorMessage(undefined)).toBe("No pudimos generar el PDF. Inténtalo de nuevo.");
  });
});
