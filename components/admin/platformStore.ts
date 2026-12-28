// components/admin/platformStore.ts — UI-SUPERADMIN (§2.2, §3.0): estado del superadmin.
// - Empresa activa (id + nombre), guardada en AsyncStorage (clave `condomina.superadmin.orgId`): sobrevive a recargas.
// - Lista de empresas (`GET /tenant?page=0&size=200&includeArchived=true`): UNA petición por sesión, compartida por el
//   selector de empresa, Inicio y Empresas. `loadTenants(true)` la vuelve a pedir (tras crear o cambiar un estado).
// Sin `zustand/middleware` (persist): su build ESM usa `import.meta` y Metro web no lo admite.
// SA-REV-02: todo esto es de UNA cuenta. Al cerrar sesión (el token pasa a null: botón, 401, aviso de privacidad…) se
// olvidan la empresa guardada y la lista; y la empresa guardada lleva su dueño (`owner`: id o correo de /auth/me), así
// que si entra otra cuenta en el mismo navegador sin haber cerrado sesión, también se descarta.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { create } from "zustand";
import { apiAuth } from "../../lib/api";
import { useApp } from "../../lib/store";
import { isSelectableOrgId } from "../../lib/activeOrg";
import { toTenants, type TenantDto } from "../../lib/platform";

export const ACTIVE_ORG_KEY = "condomina.superadmin.orgId";

type TenantsState = { data: TenantDto[] | null; loading: boolean; error: boolean };
type PlatformState = {
  orgId: string;
  orgName: string;
  /** De qué cuenta es la empresa guardada (SA-REV-02). */
  owner: string;
  /** Ya se leyó la empresa guardada (antes de eso no se sabe si hay una). */
  hydrated: boolean;
  tenants: TenantsState;
  setActiveOrg: (orgId: string, orgName?: string) => void;
  forgetActiveOrg: () => void;
  /** Cierre de sesión o cambio de cuenta: sin empresa activa, sin la guardada y sin la lista de empresas. */
  reset: () => void;
  loadTenants: (force?: boolean) => Promise<void>;
};

/** En el render estático (web sin `window`) no hay almacenamiento. */
const canStore = () => !(Platform.OS === "web" && typeof window === "undefined");
/** Dueño de la sesión actual ("" si aún no se sabe). */
const currentOwner = (): string => { const me: any = useApp.getState().me; return String(me?.id ?? me?.email ?? ""); };
function save(orgId: string, orgName: string, owner: string) {
  if (!canStore()) return;
  const op = orgId ? AsyncStorage.setItem(ACTIVE_ORG_KEY, JSON.stringify({ orgId, orgName, owner })) : AsyncStorage.removeItem(ACTIVE_ORG_KEY);
  op.catch((e: any) => console.warn("[platform] no se pudo guardar la empresa activa", e?.message ?? e));
}

let inflight: Promise<void> | null = null;

export const usePlatformStore = create<PlatformState>()((set, get) => ({
  orgId: "",
  orgName: "",
  owner: "",
  hydrated: false,
  tenants: { data: null, loading: false, error: false },
  setActiveOrg: (orgId, orgName) => {
    if (!isSelectableOrgId(orgId)) return;
    const s = get();
    const name = String(orgName ?? s.tenants.data?.find((t) => t.id === orgId)?.name ?? (s.orgId === orgId ? s.orgName : "") ?? "");
    const owner = currentOwner();
    set({ orgId, orgName: name, owner });
    save(orgId, name, owner);
  },
  forgetActiveOrg: () => { set({ orgId: "", orgName: "", owner: "" }); save("", "", ""); },
  reset: () => {
    set({ orgId: "", orgName: "", owner: "", tenants: { data: null, loading: false, error: false } });
    save("", "", "");
  },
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

/** ¿La empresa guardada es de otra cuenta? (sin dueño también cuenta como ajena; "" = aún no se sabe quién entró) */
function foreign(owner: string): boolean {
  const who = currentOwner();
  return !!who && owner !== who;
}

// Lee la empresa recordada una vez, al importar. Un id inválido o de otra cuenta se descarta.
if (canStore()) {
  AsyncStorage.getItem(ACTIVE_ORG_KEY)
    .then((raw) => {
      const v = raw ? JSON.parse(raw) : null;
      if (!usePlatformStore.getState().orgId && v && isSelectableOrgId(v.orgId)) {
        const owner = String(v.owner ?? "");
        if (foreign(owner)) save("", "", "");
        else usePlatformStore.setState({ orgId: v.orgId, orgName: String(v.orgName ?? ""), owner });
      }
    })
    .catch((e: any) => console.warn("[platform] no se pudo leer la empresa activa", e?.message ?? e))
    .finally(() => usePlatformStore.setState({ hydrated: true }));
} else {
  usePlatformStore.setState({ hydrated: true });
}

// SA-REV-02: cerrar sesión borra todo; entrar con otra cuenta descarta la empresa guardada de la anterior.
useApp.subscribe((state, prev) => {
  if (prev.token && !state.token) { usePlatformStore.getState().reset(); return; }
  const me: any = state.me;
  const prevMe: any = prev.me;
  if (me === prevMe || !me) return;
  const who = String(me.id ?? me.email ?? "");
  const prevWho = String(prevMe?.id ?? prevMe?.email ?? "");
  const s = usePlatformStore.getState();
  if (prevWho && who !== prevWho) { s.reset(); return; }
  if (s.orgId && s.owner !== who) s.reset();
});
