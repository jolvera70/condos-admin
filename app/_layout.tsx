// app/_layout.tsx (extracto)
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

  useEffect(() => {
    if (!boot) return;
    const inAuth = segments[0] === "(auth)";
    if (!token && !inAuth) router.replace("/login");
    if (token && inAuth) router.replace(landingRouteFor(me) as any);
  }, [boot, token, me, segments, router]);

  const fontsReady = fontsLoaded || !!fontError || fontTimeout;
  return (
    <>
      {/* QA-S3-H1: <title> por defecto (también en el HTML estático); cada pantalla lo afina con su propio Head. */}
      <Head><title>condomina</title></Head>
      {boot && fontsReady ? (
        <ToastProvider>
          <Slot />
        </ToastProvider>
      ) : null}
    </>
  );
}
