// components/admin/LegacyRedirect.tsx — UI-SUPERADMIN (SA-D2): las rutas viejas /admin/{users,boards,board-*} llevan a
// su equivalente en (company) con los mismos parámetros. Si traen `orgId`, primero lo fijan como empresa activa.
// Se borran en el Sprint 14 (SA-BL-7).
import { Redirect, useLocalSearchParams } from "expo-router";
import React, { useEffect, useState } from "react";
import { isSelectableOrgId } from "../../lib/activeOrg";
import { usePlatformStore } from "./platformStore";

export function LegacyRedirect({ to }: { to: string }) {
  const params = useLocalSearchParams<Record<string, string>>();
  const setActiveOrg = usePlatformStore((s) => s.setActiveOrg);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (isSelectableOrgId(params.orgId)) setActiveOrg(params.orgId);
    setReady(true);
  }, [params.orgId, setActiveOrg]);
  if (!ready) return null;
  const keep: Record<string, string> = {};
  for (const k of ["orgId", "boardId", "boardName", "tab", "taskId"]) if (typeof params[k] === "string" && params[k]) keep[k] = params[k];
  return <Redirect href={{ pathname: to, params: keep } as any} />;
}
