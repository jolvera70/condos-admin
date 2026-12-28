// app/index.tsx
// S3-02 (U12): antes el index de (admin) resolvía "/" y mandaba a cada quien a su landing. Al mover las rutas
// de superadmin a /admin/*, este index raíz toma ese papel (misma lógica que login.tsx y los _layout raíz).
// La ambigüedad de "/" entre (company), (operator) y (condomino) queda en ARQ-23 (Sprint 4).
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";
import { isSelectableOrgId, isSuperadmin } from "../lib/activeOrg";
import { landingRouteFor } from "../lib/roles";
import { useApp } from "../lib/store";

export default function RootIndex() {
  const router = useRouter();
  const { me } = useApp();
  const { orgId } = useLocalSearchParams<{ orgId?: string }>();

  useEffect(() => {
    if (!me) return;
    // UI-SUPERADMIN: "/?orgId=" es el Resumen de una empresa (recargar no debe sacar al superadmin de ella).
    if (isSuperadmin(me) && isSelectableOrgId(orgId)) router.replace({ pathname: "/(company)", params: { orgId } } as any);
    else router.replace(landingRouteFor(me) as any);
  }, [router, me, orgId]);

  return null;
}
