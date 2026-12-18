// app/(ops)/_layout.tsx
// S3-02 (criterio de Seguridad): (ops) solo para el staff que la usa; el resto se redirige a su inicio.
import { landingRouteFor } from "@/lib/roles";
import { useApp } from "@/lib/store";
import { Redirect, Slot } from "expo-router";
import RoleGate from "../../components/RoleGate";

export default function OpsLayout() {
  const { me } = useApp();
  return (
    <RoleGate allow={["SUPERADMIN", "ADMINISTRADOR", "SUPERVISOR", "OPERATIVO"]} fallback={<Redirect href={landingRouteFor(me) as any} />}>
      <Slot />
    </RoleGate>
  );
}
