// lib/csv.ts — S9-05 (§3.7): CSV en el cliente para Reportes. Puro (sin React) para probarlo con Jest.
// BOM UTF-8 (Excel respeta los acentos), separador ",", comillas RFC 4180 y saltos CRLF.

export const BOM = "\uFEFF";

export type CsvCell = string | number | null | undefined;

/** Escapa una celda según RFC 4180: entre comillas si trae coma, comillas o salto de línea. */
export function csvCell(v: CsvCell): string {
  if (v == null) return "";
  const s = typeof v === "number" ? (Number.isFinite(v) ? String(v) : "") : String(v);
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
