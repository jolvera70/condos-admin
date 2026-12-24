// components/privacy/PrivacyGate.tsx
// S12-04 (Diseño §3.3): pantalla completa (no un Dialog) que bloquea la app hasta aceptar el aviso de privacidad
// vigente. La aceptación (versión + fecha) se guarda en el servidor. "No acepto" → confirmar → cerrar sesión.
import Head from "expo-router/head";
import React, { useState } from "react";
import { Platform, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { DocumentLayout } from "@/components/auth/AuthLayout";
import { PrivacyBody, PrivacyMeta } from "@/components/privacy/PrivacyDocument";
import { PRIVACY_CONSENT_LABEL, currentPrivacyVersion } from "@/content/avisoPrivacidad";
import { apiAuth } from "@/lib/api";
import { AuthStorage } from "@/lib/auth";
import { useApp } from "@/lib/store";
import { Banner, Button, Card, Checkbox, Dialog, color, layout, shadow, space, type } from "@/theme";

const raised: any = Platform.OS === "web" ? { boxShadow: shadow.md.web } : shadow.md.native;

export function PrivacyGate() {
  const { me, setMe, setToken, setPrivacyRequired, logout } = useApp();
  const { width } = useWindowDimensions();
  const isMobile = width < layout.breakpointMobile;
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [decline, setDecline] = useState(false);
  const updated = !!me?.privacy?.acceptedVersion && me.privacy.acceptedVersion !== currentPrivacyVersion(me);

  const accept = async () => {
    if (!checked || busy) return;
    setBusy(true);
    setError(false);
    try {
      // S12-06 (S12-REV-02): se acepta la versión vigente que publica el servidor; la respuesta trae un token renovado
      // (con la versión aceptada, mismo vencimiento) que sustituye al actual, en memoria y, si estaba guardado, en disco.
      const r: any = await apiAuth("/auth/me/privacy-acceptance", "POST", { version: currentPrivacyVersion(me) });
      if (r?.token) {
        if (await AuthStorage.get()) await AuthStorage.set(r.token);
        setToken(r.token);
      }
      const fresh = await apiAuth("/auth/me", "GET");
      setMe(fresh);
      setPrivacyRequired(false);
    } catch (e: any) {
      if (e?.status === 409) {
        // El aviso cambió mientras estaba abierto: se recarga la versión vigente y se pide aceptar de nuevo.
        try { setMe(await apiAuth("/auth/me", "GET")); } catch { /* el error de abajo basta */ }
      }
      if (e?.status !== 401) setError(true);
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    setDecline(false);
    await AuthStorage.clear();
    logout();
  };

  const intro = (
    <View style={{ gap: space[2] }}>
      <Text accessibilityRole="header" aria-level={1} style={[type.h1, { color: color.text.primary }]}>
        {updated ? "Actualizamos nuestro aviso de privacidad" : "Antes de continuar, revisa nuestro aviso de privacidad"}
      </Text>
      {updated && <Text style={[type.body, { color: color.text.secondary }]}>Revisa los cambios y acéptalos para seguir usando condomina.</Text>}
      <Text style={[type.body, { color: color.text.secondary }]}>
        Explica qué datos tuyos tratamos (como tu nombre, correo, unidad y tus pagos), para qué y cómo ejercer tus derechos.
      </Text>
      <PrivacyMeta />
    </View>
  );

  const actions = (
    <View style={{ gap: space[3] }}>
      {error && <View testID="privacy-gate-error"><Banner tone="error" message="No pudimos guardar tu aceptación. Inténtalo de nuevo." /></View>}
      <Checkbox testID="privacy-gate-check" checked={checked} onChange={setChecked} label={PRIVACY_CONSENT_LABEL} />
      <View style={{ flexDirection: isMobile ? "column-reverse" : "row", justifyContent: "flex-end", gap: space[2] }}>
        <Button testID="privacy-gate-decline" variant="secondary" label="No acepto" onPress={() => setDecline(true)} fullWidth={isMobile} />
        <Button testID="privacy-gate-accept" label="Aceptar y continuar" loadingLabel="Guardando…" loading={busy} disabled={!checked}
          onPress={accept} fullWidth={isMobile} />
      </View>
    </View>
  );

  const webVh: any = Platform.OS === "web" ? { maxHeight: "50vh" } : { maxHeight: 420 };
  const pad = isMobile ? layout.pagePaddingMobile : layout.pagePaddingDesktop;

  return (
    <>
      <Head><title>Aviso de privacidad · condomina</title></Head>
      <DocumentLayout
        footer={isMobile ? (
          <View style={[{ backgroundColor: color.bg.surface, borderTopWidth: 1, borderTopColor: color.border.subtle, padding: space[4] }, raised]}>
            {actions}
          </View>
        ) : undefined}>
        <ScrollView testID="privacy-gate" focusable accessibilityLabel="Aviso de privacidad" style={{ flex: 1 }} contentContainerStyle={{ padding: pad, paddingBottom: pad + space[4] }}>
          <View style={{ width: "100%", maxWidth: 760, alignSelf: "center", gap: space[5] }}>
            {intro}
            {isMobile ? (
              <PrivacyBody />
            ) : (
              <>
                <Card padding="md">
                  <ScrollView testID="privacy-gate-doc" style={webVh} nestedScrollEnabled focusable accessibilityLabel="Texto del aviso de privacidad">
                    <PrivacyBody />
                  </ScrollView>
                </Card>
                {actions}
              </>
            )}
          </View>
        </ScrollView>
      </DocumentLayout>
      <Dialog visible={decline} testID="privacy-decline-dialog" title="¿Salir sin aceptar?" onClose={() => setDecline(false)}
        secondary={{ label: "Volver al aviso", onPress: () => setDecline(false), testID: "privacy-decline-back" }}
        primary={{ label: "Cerrar sesión", onPress: signOut, testID: "privacy-decline-confirm" }}>
        Sin aceptar el aviso de privacidad no puedes usar condomina. Si tienes dudas, escribe al correo de privacidad que aparece en el aviso o habla con tu administración.
      </Dialog>
    </>
  );
}
