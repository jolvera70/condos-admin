import { create } from "zustand";

type Org = { orgId: string; role: string; status?: string };

type AppState = {
  token: string | null; // ← puede ser null
  // S12-04: privacy = aceptación del aviso de privacidad que guarda el servidor (null si nunca lo aceptó).
  me: { id?: string; email?: string; roles?: string[]; orgs?: Org[];
    privacy?: { acceptedVersion?: string | null; acceptedAt?: string | null; currentVersion?: string | null; required?: boolean } | null } | null;
  // S12-06 (S12-REV-02): el servidor respondió 403 PRIVACY_NOT_ACCEPTED (el token no lleva la versión vigente).
  privacyRequired: boolean;
  setToken: (t: string | null) => void;
  setPrivacyRequired: (v: boolean) => void;
  setMe: (m: AppState["me"]) => void;
  logout: () => void;
};

export const useApp = create<AppState>((set) => ({
  token: null,
  me: null,
  privacyRequired: false,
  setToken: (t) => set({ token: t, ...(t ? {} : { me: null, privacyRequired: false }) }),
  setPrivacyRequired: (v) => set({ privacyRequired: v }),
  setMe: (m) => set({ me: m }),
  logout: () => set({ token: null, me: null, privacyRequired: false }), // ← limpia todo
}));