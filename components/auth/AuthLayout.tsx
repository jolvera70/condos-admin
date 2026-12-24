// components/auth/AuthLayout.tsx
// S12 (Diseño §0.1): marco común de las pantallas sin sesión (login, recuperar, restablecer, definir contraseña y
// estados del enlace). Escritorio: panel de marca índigo a la izquierda + formulario. Móvil: barra de marca de 72 px.
// Variante documento (aviso de privacidad y PrivacyGate): barra blanca de 64 px con el logo y una acción a la derecha.
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { Wordmark, color, layout, radius, space, type, webFocus } from "@/theme";

/** Enlace de texto accesible (role link, 44 px, foco visible). */
export function TextLink({ label, onPress, testID, inverse, icon, align = "flex-start" }: {
  label: string; onPress: () => void; testID?: string; inverse?: boolean; icon?: keyof typeof Ionicons.glyphMap;
  align?: "flex-start" | "flex-end" | "center";
}) {
  const fg = inverse ? color.text.onBrand : color.text.link;
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="link" accessibilityLabel={label}
      style={(s: any) => [{ minHeight: layout.minTouch, flexDirection: "row", alignItems: "center", gap: space[1], alignSelf: align, borderRadius: radius.sm }, webFocus(!!s.focused)]}>
      {({ hovered, focused }: any) => (
        <>
          {icon && <Ionicons name={icon} size={18} color={fg} />}
          <Text style={[type.body, { color: fg, textDecorationLine: hovered || focused ? "underline" : "none" }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

/** Estado con ícono grande (enviado, listo, enlace vencido). */
export function AuthStatus({ icon, tone, title, children, testID }: {
  icon: keyof typeof Ionicons.glyphMap; tone: "info" | "success" | "warning"; title: string; children?: React.ReactNode; testID?: string;
}) {
  const t = tone === "info" ? { bg: color.action.subtleBg, fg: color.action.subtleText }
    : tone === "success" ? { bg: color.feedback.success.bg, fg: color.feedback.success.fg }
    : { bg: color.feedback.warning.bg, fg: color.feedback.warning.fg };
  return (
    <View testID={testID} style={{ gap: space[4] }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: t.bg, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={icon} size={40} color={t.fg} accessibilityElementsHidden importantForAccessibility="no" />
      </View>
      <Text accessibilityRole="header" aria-level={1} style={[type.h1, { color: color.text.primary }]}>{title}</Text>
      {children}
    </View>
  );
}

const COPYRIGHT = "© 2026 condomina · Hecho en México";

export function AuthLayout({ children, panel, mobileFooter = true }: {
  children: React.ReactNode; panel?: React.ReactNode;
  /** En móvil, pie con el enlace al aviso (el login ya lo tiene en su formulario). */
  mobileFooter?: boolean;
}) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isMobile = width < layout.breakpointMobile;
  const privacy = () => router.push("/aviso-de-privacidad" as any);
  const form = <View style={{ width: "100%", maxWidth: 400, gap: space[5] }}>{children}</View>;

  if (isMobile) {
    return (
      <View style={{ flex: 1, backgroundColor: color.bg.page }}>
        <View style={{ height: 72, backgroundColor: color.bg.brand, justifyContent: "center", paddingHorizontal: space[6] }}>
          <Wordmark inverse />
        </View>
        <ScrollView contentContainerStyle={{ padding: space[6], gap: space[6] }} keyboardShouldPersistTaps="handled">
          {form}
          {mobileFooter && (
            <View style={{ borderTopWidth: 1, borderTopColor: color.border.subtle, paddingTop: space[2] }}>
              <TextLink testID="auth-privacy-link" label="Aviso de privacidad" onPress={privacy} />
              <Text style={[type.caption, { color: color.text.muted }]}>{COPYRIGHT}</Text>
            </View>
          )}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, flexDirection: "row", backgroundColor: color.bg.page }}>
      <View style={{ width: "51%", backgroundColor: color.bg.brand, paddingVertical: space[12], paddingHorizontal: 56, justifyContent: "space-between", overflow: "hidden" }}>
        {/* Motivo decorativo de arcos (oculto a lectores de pantalla) */}
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
          style={{ position: "absolute", right: -120, bottom: -120, width: 420, height: 420 }}>
          {[420, 320, 220].map((d) => (
            <View key={d} style={{ position: "absolute", right: (420 - d) / 2, bottom: (420 - d) / 2, width: d, height: d, borderRadius: d / 2, borderWidth: 1, borderColor: color.text.onBrandMuted, opacity: 0.16 }} />
          ))}
        </View>
        <Wordmark inverse />
        {panel ?? <View />}
        <View style={{ gap: space[1] }}>
          <TextLink testID="auth-privacy-link" label="Aviso de privacidad" onPress={privacy} inverse />
          <Text style={[type.caption, { color: color.text.onBrandMuted }]}>{COPYRIGHT}</Text>
        </View>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center", padding: space[8] }} keyboardShouldPersistTaps="handled">
        {form}
      </ScrollView>
    </View>
  );
}

/** Variante documento: barra blanca de 64 px con el logo y una acción ("Iniciar sesión" o "Volver"). */
export function DocumentLayout({ children, action, footer }: {
  children: React.ReactNode;
  action?: { label: string; onPress: () => void; testID?: string; icon?: keyof typeof Ionicons.glyphMap };
  /** Barra fija inferior (PrivacyGate en móvil). */
  footer?: React.ReactNode;
}) {
  const webFull: any = Platform.OS === "web" ? { height: "100vh" } : {};
  return (
    <View style={[{ flex: 1, backgroundColor: color.bg.page }, webFull]}>
      <View style={{ height: 64, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: color.bg.surface, borderBottomWidth: 1, borderBottomColor: color.border.subtle, paddingHorizontal: space[4] }}>
        <Wordmark />
        {action && <TextLink testID={action.testID} label={action.label} onPress={action.onPress} icon={action.icon} />}
      </View>
      <View style={{ flex: 1, minHeight: 0 }}>{children}</View>
      {footer}
    </View>
  );
}
