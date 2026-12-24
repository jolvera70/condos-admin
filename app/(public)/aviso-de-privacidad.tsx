// app/(public)/aviso-de-privacidad.tsx
// S12-04 (Diseño §3.2): Aviso de privacidad, público (con y sin sesión). Índice con anclas (Select en móvil),
// versión y fecha, banner de borrador e "Imprimir" en web.
import { useRouter } from "expo-router";
import Head from "expo-router/head";
import React, { useRef, useState } from "react";
import { Platform, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { DocumentLayout, TextLink } from "@/components/auth/AuthLayout";
import { PrivacyBody, PrivacyMeta } from "@/components/privacy/PrivacyDocument";
import { PRIVACY_SECTIONS } from "@/content/avisoPrivacidad";
import { landingRouteFor } from "@/lib/roles";
import { useApp } from "@/lib/store";
import { Button, Select, color, layout, space, type } from "@/theme";

export default function AvisoDePrivacidad() {
  const router = useRouter();
  const { token, me } = useApp();
  const { width } = useWindowDimensions();
  const isMobile = width < layout.breakpointMobile;
  const scroll = useRef<ScrollView>(null);
  const bodyY = useRef(0);
  const ys = useRef<Record<string, number>>({});
  const [jump, setJump] = useState("");
  const pad = isMobile ? layout.pagePaddingMobile : layout.pagePaddingDesktop;

  const goTo = (id: string) => {
    const y = ys.current[id];
    if (y != null) scroll.current?.scrollTo({ y: Math.max(0, pad + bodyY.current + y - space[4]), animated: true });
  };

  const action = token
    ? { label: "Volver", icon: "chevron-back" as const, testID: "privacy-back", onPress: () => (router.canGoBack() ? router.back() : router.replace(landingRouteFor(me) as any)) }
    : { label: "Iniciar sesión", testID: "privacy-login", onPress: () => router.replace("/login" as any) };

  return (
    <>
      <Head><title>Aviso de privacidad · condomina</title></Head>
      <DocumentLayout action={action}>
        <ScrollView ref={scroll} testID="privacy" style={{ flex: 1 }} contentContainerStyle={{ padding: pad, paddingBottom: pad + space[8] }}>
          <View style={{ width: "100%", maxWidth: 760, alignSelf: "center", gap: space[6] }}>
            <View style={{ gap: space[2] }}>
              <Text accessibilityRole="header" aria-level={1} style={[type.h1, { color: color.text.primary }]}>Aviso de privacidad</Text>
              <PrivacyMeta />
            </View>
            <View style={{ flexDirection: isMobile ? "column" : "row", gap: space[3], alignItems: isMobile ? "stretch" : "flex-start", justifyContent: "space-between" }}>
              {isMobile ? (
                <Select testID="privacy-jump" label="Ir al apartado" value={jump} placeholder="Elige un apartado"
                  options={PRIVACY_SECTIONS.map((s) => ({ value: s.id, label: s.title }))}
                  onChange={(v) => { setJump(v); goTo(v); }} />
              ) : (
                <View testID="privacy-index" accessibilityRole={"navigation" as any} aria-label="Índice" style={{ flex: 1 }}>
                  <Text style={[type.label, { color: color.text.secondary }]}>Contenido</Text>
                  {PRIVACY_SECTIONS.map((s) => <TextLink key={s.id} testID={`privacy-index-${s.id}`} label={s.title} onPress={() => goTo(s.id)} />)}
                </View>
              )}
              {Platform.OS === "web" && (
                <Button testID="privacy-print" variant="secondary" icon="print-outline" label="Imprimir"
                  onPress={() => typeof window !== "undefined" && window.print()} />
              )}
            </View>
            <View onLayout={(e) => { bodyY.current = e.nativeEvent.layout.y; }}>
              <PrivacyBody onSectionY={(id, y) => { ys.current[id] = y; }} />
            </View>
          </View>
        </ScrollView>
      </DocumentLayout>
    </>
  );
}
