// app/_layout.tsx (extracto)
import { PrivacyGate } from "@/components/privacy/PrivacyGate";
import { needsPrivacyAcceptance } from "@/content/avisoPrivacidad";
import { api, apiAuth } from "@/lib/api";
import { AuthStorage } from "@/lib/auth";
import { landingRouteFor } from "@/lib/roles";
import { useApp } from "@/lib/store";
import { Button, ErrorState, LoadingState, ToastProvider, color, space } from "@/theme";
import { FONT_LOAD_TIMEOUT_MS, interFonts } from "@/theme/fonts";
import { useFonts } from "expo-font";
import { Slot, useRouter, useSegments } from "expo-router";
import Head from "expo-router/head";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

export default function RootLayout() {
  const { token, me, privacyRequired, setToken, setMe, logout } = useApp();
  const [boot, setBoot] = useState(false);
  // S3-02: Inter empaquetada. No se espera más de FONT_LOAD_TIMEOUT_MS: si no carga, la UI sale con la
  // pila del sistema (cada familia en tokens.ts lleva el respaldo), nunca pantalla en blanco indefinida.
  const [fontsLoaded, fontError] = useFonts(interFonts);
  const [fontTimeout, setFontTimeout] = useState(false);
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    const t = setTimeout(() => setFontTimeout(true), FONT_LOAD_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    (async () => {
      const t = await AuthStorage.get();
      if (t) {
        setToken(t);
        try {
          const data = await api("/auth/me", "GET", undefined, t);
          setMe(data);
        } catch {
          logout();
        }
      }
      setBoot(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setToken]);

  // S12 (Diseño §0.2): el grupo (public) (restablecer, definir contraseña, aviso de privacidad) se muestra con o sin
  // sesión: la guardia no lo redirige ni a login ni a la landing.
  const inPublic = segments[0] === "(public)";
  useEffect(() => {
    if (!boot) return;
    const inAuth = segments[0] === "(auth)";
    if (segments[0] === "(public)") return;
    if (!token && !inAuth) router.replace("/login");
    if (token && inAuth) router.replace(landingRouteFor(me) as any);
  }, [boot, token, me, segments, router]);

  // S12-04: con sesión y sin aceptar la versión vigente del aviso, la app completa queda detrás de PrivacyGate
  // (SUPERADMIN exento). Las rutas públicas y de autenticación no se bloquean.
  const inApp = !!token && !inPublic && segments[0] !== "(auth)";
  // S12-06 (S12-REV-02): también si el servidor respondió 403 PRIVACY_NOT_ACCEPTED (token sin la versión vigente).
  const gate = inApp && !!me && (needsPrivacyAcceptance(me) || privacyRequired);
  // S12-06 (S12-REV-01): con token pero sin `me` nunca se muestra la app (no se sabría si debe aceptar el aviso):
  // carga, o error con «Reintentar» / «Cerrar sesión».
  const noMe = inApp && !me;

  const fontsReady = fontsLoaded || !!fontError || fontTimeout;
  return (
    <>
      {/* QA-S3-H1: <title> por defecto (también en el HTML estático); cada pantalla lo afina con su propio Head. */}
      <Head><title>condomina</title></Head>
      {boot && fontsReady ? (
        <ToastProvider>
          {noMe ? <SessionRecovery /> : gate ? <PrivacyGate /> : <Slot />}
        </ToastProvider>
      ) : null}
    </>
  );
}

/** S12-06 (S12-REV-01): sesión sin perfil (`/auth/me` no respondió): se vuelve a pedir o se cierra la sesión. */
function SessionRecovery() {
  const { token, setMe, logout } = useApp();
  const [state, setState] = useState<"loading" | "error">("loading");
  const load = useCallback(async () => {
    setState("loading");
    try {
      const data = await apiAuth("/auth/me", "GET");
      if (!data) throw new Error("sin me");
      setMe(data);
    } catch {
      setState("error");
    }
  }, [setMe]);
  useEffect(() => { if (token) load(); }, [token, load]);
  const signOut = async () => {
    await AuthStorage.clear();
    logout();
  };
  return (
    <View testID="session-recovery" style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: space[6], backgroundColor: color.bg.page }}>
      <View style={{ width: "100%", maxWidth: 420, gap: space[3] }}>
        {state === "loading" ? (
          <LoadingState variant="fields" rows={2} testID="session-recovery-loading" />
        ) : (
          <>
            <ErrorState testID="session-recovery-error" message="No pudimos cargar tu sesión." description="Revisa tu conexión e inténtalo de nuevo." onRetry={load} />
            <Button testID="session-recovery-logout" variant="ghost" label="Cerrar sesión" icon="log-out-outline" onPress={signOut} />
          </>
        )}
      </View>
    </View>
  );
}
