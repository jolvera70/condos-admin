// components/admin/platformStore.ts — UI-SUPERADMIN (§2.2, §3.0): estado del superadmin.
// - Empresa activa (id + nombre), guardada en AsyncStorage (clave `condomina.superadmin.orgId`): sobrevive a recargas.
// - Lista de empresas (`GET /tenant?page=0&size=200&includeArchived=true`): UNA petición por sesión, compartida por el
//   selector de empresa, Inicio y Empresas. `loadTenants(true)` la vuelve a pedir (tras crear o cambiar un estado).
// Sin `zustand/middleware` (persist): su build ESM usa `import.meta` y Metro web no lo admite.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { create } from "zustand";
import { apiAuth } from "../../lib/api";
import { isSelectableOrgId } from "../../lib/activeOrg";
import { toTenants, type TenantDto } from "../../lib/platform";

export const ACTIVE_ORG_KEY = "condomina.superadmin.orgId";

type TenantsState = { data: TenantDto[] | null; loading: boolean; error: boolean };
type PlatformState = {
  orgId: string;
  orgName: string;
  /** Ya se leyó la empresa guardada (antes de eso no se sabe si hay una). */
  hydrated: boolean;
  tenants: TenantsState;
  setActiveOrg: (orgId: string, orgName?: string) => void;
  forgetActiveOrg: () => void;
  loadTenants: (force?: boolean) => Promise<void>;
};

/** En el render estático (web sin `window`) no hay almacenamiento. */
const canStore = () => !(Platform.OS === "web" && typeof window === "undefined");
function save(orgId: string, orgName: string) {
  if (!canStore()) return;
  const op = orgId ? AsyncStorage.setItem(ACTIVE_ORG_KEY, JSON.stringify({ orgId, orgName })) : AsyncStorage.removeItem(ACTIVE_ORG_KEY);
  op.catch((e: any) => console.warn("[platform] no se pudo guardar la empresa activa", e?.message ?? e));
}

let inflight: Promise<void> | null = null;

export const usePlatformStore = create<PlatformState>()((set, get) => ({
  orgId: "",
  orgName: "",
  hydrated: false,
  tenants: { data: null, loading: false, error: false },
  setActiveOrg: (orgId, orgName) => {
    if (!isSelectableOrgId(orgId)) return;
    const s = get();
    const name = String(orgName ?? s.tenants.data?.find((t) => t.id === orgId)?.name ?? (s.orgId === orgId ? s.orgName : "") ?? "");
    set({ orgId, orgName: name });
    save(orgId, name);
  },
  forgetActiveOrg: () => { set({ orgId: "", orgName: "" }); save("", ""); },
  loadTenants: async (force = false) => {
    if (inflight) return inflight;
    if (!force && get().tenants.data) return;
    set((s) => ({ tenants: { ...s.tenants, loading: true, error: false } }));
    inflight = (async () => {
      try {
        const raw = await apiAuth("/tenant?page=0&size=200&includeArchived=true", "GET");
        set({ tenants: { data: toTenants(raw), loading: false, error: false } });
      } catch (e: any) {
        console.warn("[platform] falló /tenant", e?.status ?? "", e?.message ?? e);
        set((s) => ({ tenants: { ...s.tenants, loading: false, error: true } }));
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  },
}));

// Lee la empresa recordada una vez, al importar. Un id inválido se descarta.
if (canStore()) {
  AsyncStorage.getItem(ACTIVE_ORG_KEY)
    .then((raw) => {
      const v = raw ? JSON.parse(raw) : null;
      if (!usePlatformStore.getState().orgId && v && isSelectableOrgId(v.orgId)) {
        usePlatformStore.setState({ orgId: v.orgId, orgName: String(v.orgName ?? "") });
      }
    })
    .catch((e: any) => console.warn("[platform] no se pudo leer la empresa activa", e?.message ?? e))
    .finally(() => usePlatformStore.setState({ hydrated: true }));
} else {
  usePlatformStore.setState({ hydrated: true });
}
