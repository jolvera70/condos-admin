// app/admin/_layout.tsx
// S3-02 (U12 + criterio de Seguridad): las pantallas de superadmin viven en el segmento real /admin/* (antes
// el grupo (admin) producía las mismas URL que (company), y recargar /board-* abría la pantalla de superadmin).
// Además van detrás de RoleGate: quien no es SUPERADMIN se redirige a su inicio. El backend sigue validando.
import { landingRouteFor } from "@/lib/roles";
import { useApp } from "@/lib/store";
import { Redirect, Stack } from "expo-router";
import 'react-native-gesture-handler';
import RoleGate from "../../components/RoleGate";

export default function AdminLayout() {
  const { me } = useApp();
  return (
    <RoleGate allow={["SUPERADMIN"]} fallback={<Redirect href={landingRouteFor(me) as any} />}>
      <Stack screenOptions={{ headerShown: true }}>
        <Stack.Screen name="index" options={{ title: "Panel Admin" }} />
        <Stack.Screen name="tenants" options={{ title: "" }} />
        <Stack.Screen name="users" options={{ title: "" }} />
        <Stack.Screen name="boards" options={{ title: "" }} />
      </Stack>
    </RoleGate>
  );
}
