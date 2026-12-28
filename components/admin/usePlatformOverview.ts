// components/admin/usePlatformOverview.ts — UI-SUPERADMIN (§3.0): datos de Inicio y Empresas, sin endpoints nuevos.
// 1) /tenant (una vez por sesión, platformStore) · 2) /user/users sin orgId (el superadmin recibe a todas las personas)
// · 3) /board/boards?orgId=…&size=1 por empresa activa o suspendida (totalElements), concurrencia 4 y tope de 50.
// Las fuentes 2 y 3 pueden fallar sin romper la pantalla: sus columnas quedan en "—" y "Reintentar" repite solo esas.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiAuth } from "../../lib/api";
import { boardCountTargets, joinTenants, mapLimit, type TenantVm } from "../../lib/platform";
import type { PersonDto } from "../../lib/people";
import { useSource } from "../../lib/useSource";
import { usePlatformStore } from "./platformStore";

export type PlatformOverview = {
  rows: TenantVm[];
  /** /tenant: cargando por primera vez / falló sin datos. */
  loading: boolean;
  error: boolean;
  usersError: boolean;
  boardsError: boolean;
  boardsLoading: boolean;
  usersLoading: boolean;
  reloadTenants: () => Promise<void>;
  reloadUsers: () => Promise<void>;
  retryPartial: () => void;
};

export function usePlatformOverview(): PlatformOverview {
  const tenants = usePlatformStore((s) => s.tenants);
  const loadTenants = usePlatformStore((s) => s.loadTenants);
  useEffect(() => { loadTenants(); }, [loadTenants]);

  const usersSrc = useSource<PersonDto[]>("all", async () => {
    const raw: any = await apiAuth("/user/users", "GET");
    return Array.isArray(raw) ? raw : raw?.content ?? [];
  }, "user/users (plataforma)");

  // Total de condominios por empresa. Se piden solo las empresas que aún no tienen dato (o todas al reintentar).
  const targets = useMemo(() => (tenants.data ? boardCountTargets(tenants.data) : []), [tenants.data]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [boardsFailed, setBoardsFailed] = useState(false);
  const [boardsLoading, setBoardsLoading] = useState(false);
  const asked = useRef(new Set<string>());
  const loadCounts = useCallback(async (ids: string[]) => {
    if (!ids.length) return;
    ids.forEach((id) => asked.current.add(id));
    setBoardsLoading(true);
    setBoardsFailed(false);
    const r = await mapLimit(ids, 4, async (id) => {
      const raw: any = await apiAuth(`/board/boards?orgId=${encodeURIComponent(id)}&size=1&includeArchived=false`, "GET");
      return typeof raw?.totalElements === "number" ? raw.totalElements : Array.isArray(raw) ? raw.length : (raw?.content ?? []).length;
    });
    if (r.failed.length) {
      console.warn("[platform] falló el total de condominios de", r.failed.length, "empresas");
      r.failed.forEach((id) => asked.current.delete(id));
    }
    setCounts((c) => { const n = { ...c }; r.ok.forEach((v, k) => { n[k] = v; }); return n; });
    setBoardsFailed(r.failed.length > 0);
    setBoardsLoading(false);
  }, []);
  useEffect(() => {
    const missing = targets.filter((id) => !asked.current.has(id));
    if (missing.length) loadCounts(missing);
  }, [targets, loadCounts]);

  const rows = useMemo(() => {
    if (!tenants.data) return [];
    const haveAll = targets.every((id) => typeof counts[id] === "number");
    return joinTenants(tenants.data, usersSrc.data, haveAll || Object.keys(counts).length ? counts : null);
  }, [tenants.data, usersSrc.data, counts, targets]);

  const retryPartial = () => {
    if (usersSrc.error) usersSrc.reload();
    if (boardsFailed) loadCounts(targets.filter((id) => !asked.current.has(id)));
  };

  return {
    rows,
    loading: !tenants.data && !tenants.error,
    error: !tenants.data && tenants.error,
    usersError: !!usersSrc.error,
    usersLoading: usersSrc.loading && !usersSrc.data,
    boardsError: boardsFailed,
    boardsLoading,
    reloadTenants: () => loadTenants(true),
    reloadUsers: usersSrc.reload,
    retryPartial,
  };
}
