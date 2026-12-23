// lib/incidents.ts — UI-CONDOMINO CO-1 (ui-op-cond.md): reglas puras de "Incidencias" del condómino. Sin React.

export type IncidentDto = {
  id: string; boardId?: string | null; title?: string | null; description?: string | null; status?: string | null;
  createdAt?: string | null; reportedBy?: string | null;
  /** S11-03 (ARQ-70): unidad desde la que se reportó (null: reportada por el personal o legado). */
  unitId?: string | null;
};

export const INCIDENT_TITLE_MIN = 3;
export const INCIDENT_TITLE_MAX = 120;
export const INCIDENT_DETAILS_MAX = 1000;
export const MAX_INCIDENT_PHOTOS = 3;

/** Abiertas: recibidas o en atención. Todo lo demás (resueltas, canceladas, archivadas) va en Cerradas. */
export const isOpenIncident = (t: Pick<IncidentDto, "status">) => t.status === "OPEN" || t.status === "IN_PROGRESS";

/**
 * Solo las del condominio de la unidad elegida, de la más nueva a la más vieja. El servidor ya filtra por `boardId`
 * (S11-02) y por las unidades de la persona (S11-03); aquí además, con `unitId`, solo las de ESA unidad (si la persona
 * tiene dos unidades en el mismo condominio, cada una ve las suyas). Sin `unitId` en la incidencia se muestra.
 */
export function incidentsOfBoard<T extends IncidentDto>(list: T[], boardId: string, unitId?: string): T[] {
  return list
    .filter((t) => String(t.boardId ?? "") === boardId)
    .filter((t) => !unitId || !t.unitId || String(t.unitId) === unitId)
    .sort((a, b) => (Date.parse(b.createdAt ?? "") || 0) - (Date.parse(a.createdAt ?? "") || 0));
}

/** Error del campo "¿Qué pasa?" o null. */
export function incidentTitleProblem(title: string): string | null {
  const t = title.trim();
  if (!t) return "Escribe qué pasa.";
  if (t.length < INCIDENT_TITLE_MIN) return `Escribe al menos ${INCIDENT_TITLE_MIN} caracteres.`;
  if (t.length > INCIDENT_TITLE_MAX) return `Máximo ${INCIDENT_TITLE_MAX} caracteres.`;
  return null;
}

export function incidentDetailsProblem(details: string): string | null {
  return details.length > INCIDENT_DETAILS_MAX ? `Máximo ${INCIDENT_DETAILS_MAX} caracteres.` : null;
}

/** Texto del error al guardar (nunca el mensaje crudo del servidor). */
export function incidentSaveError(status?: number): string {
  if (status === 403) return "No tienes permiso para hacer este cambio.";
  if (status === 400) return "Revisa el título y los detalles e inténtalo de nuevo.";
  return "No pudimos guardar. Inténtalo de nuevo.";
}
