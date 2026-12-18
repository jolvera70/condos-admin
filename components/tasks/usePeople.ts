// components/tasks/usePeople.ts — nombres de personas para las listas de tareas (extraído de board-tasks.tsx para
// reutilizarlo en la vista de tareas de la empresa, TAREAS-ORG). Mismas reglas que ya tenía la pantalla del condominio.
import { useApp } from "@/lib/store";
import { useCallback, useEffect, useMemo, useState } from "react";
import { listPeople, onlyStaff, type StaffUser } from "./api";

export function useTaskPeople(orgId: string) {
  const { me } = useApp();
  const [people, setPeople] = useState<StaffUser[]>([]);

  useEffect(() => {
    if (!orgId) return;
    listPeople(orgId).then(setPeople).catch((e) => { console.error("No se pudo cargar el personal", e); setPeople([]); });
  }, [orgId]);

  const nameById = useMemo(() => new Map(people.map((u) => [u.id, u.name] as const)), [people]);
  const myName = (me as any)?.name as string | undefined;

  /** Autor de un evento o comentario ("la administración" si no hay). */
  const userName = useCallback((id?: string | null) => {
    if (!id) return "la administración";
    if (id === me?.id) return myName || nameById.get(id) || "Tú";
    return nameById.get(id) ?? "Usuario sin nombre";
  }, [nameById, me?.id, myName]);

  /** Responsable de una tarea ("" si no tiene). */
  const assigneeName = useCallback((id?: string | null) => (
    id ? (nameById.get(id) ?? (id === me?.id ? myName || "Tú" : "Usuario sin nombre")) : ""
  ), [nameById, me?.id, myName]);

  const staff = useMemo(() => onlyStaff(people), [people]);
  return { people, staff, userName, assigneeName };
}
