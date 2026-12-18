// lib/condomino.ts
import { useCallback, useEffect, useState } from "react";
import { create } from "zustand";
import { apiAuth } from "./api";

/**
 * S3-02: unidad seleccionada en el shell del condómino (solo en memoria; no se persiste). Estado de cuenta e
 * Inicio usan esta unidad en lugar de apilar una tarjeta por unidad.
 */
export const useSelectedUnitStore = create<{ unitId: string | null; setUnitId: (id: string | null) => void }>((set) => ({
  unitId: null,
  setUnitId: (unitId) => set({ unitId }),
}));

/** Unidad seleccionada (o la primera activa si no hay selección válida). */
export function pickSelectedUnit(units: MyUnit[], selectedId: string | null): MyUnit | null {
  const active = units.filter((u) => u.status !== "INACTIVE");
  return active.find((u) => u.id === selectedId) ?? active[0] ?? null;
}

export type MyUnit = {
  id: string;
  boardId: string;
  orgId: string;
  identifier: string;
  ownerName?: string;
  committeeMember: boolean;
  status: "ACTIVE" | "INACTIVE";
};

/**
 * Unidades del condómino autenticado (puede tener más de una, en distintas
 * colonias). Es "parte del comité de vigilancia" si CUALQUIERA de sus
 * unidades lo marca así — esa condición habilita Aprobaciones/Actas en el
 * menú, pero el resto del dashboard es igual para todos los condóminos.
 */
export function useMyUnits() {
  const [units, setUnits] = useState<MyUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const raw = await apiAuth("/board/units/mine", "GET");
      const list: MyUnit[] = (Array.isArray(raw) ? raw : []).map((u: any) => ({
        id: String(u.id),
        boardId: String(u.boardId),
        orgId: String(u.orgId),
        identifier: String(u.identifier),
        ownerName: u.ownerName ?? undefined,
        committeeMember: !!u.committeeMember,
        status: u.status,
      }));
      setUnits(list);
    } catch (e: any) {
      setError(e?.message ?? String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const isCommitteeMember = units.some((u) => u.committeeMember);

  return { units, loading, error, isCommitteeMember, reload: load };
}
