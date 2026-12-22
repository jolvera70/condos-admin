// lib/csv.ts — S9-05 (§3.7): CSV en el cliente para Reportes. Puro (sin React) para probarlo con Jest.
// BOM UTF-8 (Excel respeta los acentos), separador ",", comillas RFC 4180 y saltos CRLF.

export const BOM = "\uFEFF";

export type CsvCell = string | number | null | undefined;

/** Texto que ya es un número (montos de csvMoney, porcentajes): se escribe tal cual para que la hoja lo lea como número. */
const NUMERIC = /^-?\d+(\.\d+)?$/;
/** S9-REV-01: caracteres con los que Excel/Sheets interpretan una celda como fórmula. */
const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * Escapa una celda según RFC 4180: entre comillas si trae coma, comillas o salto de línea.
 * S9-REV-01 (inyección CSV): una celda de TEXTO que empiece con `=`, `+`, `-`, `@`, tab o CR se antepone con `'`
 * para que la hoja de cálculo no la ejecute como fórmula; números y montos no se tocan.
 */
export function csvCell(v: CsvCell): string {
  if (v == null) return "";
  let s = typeof v === "number" ? (Number.isFinite(v) ? String(v) : "") : String(v);
  if (typeof v === "string" && !NUMERIC.test(s) && FORMULA_START.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Monto con 2 decimales, sin "$" ni separador de miles (para que la hoja de cálculo lo lea como número). */
export function csvMoney(n: number): string {
  const v = Number.isFinite(n) ? n : 0;
  return v.toFixed(2);
}

/** Encabezado + filas → texto CSV con BOM. */
export function toCsv(header: string[], rows: CsvCell[][]): string {
  return BOM + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
