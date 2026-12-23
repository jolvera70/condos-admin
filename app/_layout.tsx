// app/_layout.tsx (extracto)
import { PrivacyGate } from "@/components/privacy/PrivacyGate";
import { needsPrivacyAcceptance } from "@/content/avisoPrivacidad";
import { api } from "@/lib/api";
import { AuthStorage } from "@/lib/auth";
import { landingRouteFor } from "@/lib/roles";
import { useApp } from "@/lib/store";
import { ToastProvider } from "@/theme";
import { FONT_LOAD_TIMEOUT_MS, interFonts } from "@/theme/fonts";
import { useFonts } from "expo-font";
import { Slot, useRouter, useSegments } from "expo-router";
import Head from "expo-router/head";
import { useEffect, useState } from "react";

export default function RootLayout() {
  const { token, me, setToken, setMe, logout } = useApp();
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
  const gate = !!token && !inPublic && segments[0] !== "(auth)" && needsPrivacyAcceptance(me);

  const fontsReady = fontsLoaded || !!fontError || fontTimeout;
  return (
    <>
      {/* QA-S3-H1: <title> por defecto (también en el HTML estático); cada pantalla lo afina con su propio Head. */}
      <Head><title>condomina</title></Head>
      {boot && fontsReady ? (
        <ToastProvider>
          {gate ? <PrivacyGate /> : <Slot />}
        </ToastProvider>
      ) : null}
    </>
  );
}
