// app/(auth)/login.tsx
// S3-03 (D-2): login profesional con el sistema "Cantera e Índigo". Dos columnas en escritorio (panel de marca
// índigo-900 + formulario sobre cantera-50) y solo logo + formulario en móvil. Mensajes humanos: nunca
// e.message del backend, y el mismo texto para usuario inexistente y contraseña incorrecta.
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import Head from "expo-router/head";
import React, { useCallback, useState } from "react";
import { Keyboard, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { apiAuth, login } from "../../lib/api";
import { AuthStorage } from "../../lib/auth";
import { landingRouteFor } from "../../lib/roles";
import { useApp } from "../../lib/store";
import { Banner, Button, TextField, Wordmark, color, layout, radius, space, type, webFocus } from "@/theme";

type LoginError = { tone: "error" | "warning"; title?: string; message: string } | null;

const BENEFITS = [
  "Estado de cuenta en tiempo real",
  "Conciliación de pagos por transferencia",
  "Reservas de áreas comunes sin papeleo",
];

function errorFor(status?: number): LoginError {
  // 401 y 404 (usuario inexistente) → el mismo mensaje: no permite enumerar cuentas.
  if (status === 401 || status === 404 || status === 403) {
    return { tone: "error", title: "No pudimos iniciar sesión.", message: "El correo o la contraseña no coinciden. Revísalos e inténtalo de nuevo." };
  }
  // S3-12 (SEC-12): límite de intentos de Traefik.
  if (status === 429) return { tone: "warning", message: "Demasiados intentos. Espera un minuto e inténtalo de nuevo." };
  return { tone: "error", title: "No pudimos conectar.", message: "Intenta de nuevo en un momento." };
}

export default function Login() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isMobile = width < layout.breakpointMobile;
  const { setMe, setToken } = useApp();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<LoginError>(null);
  const [busy, setBusy] = useState(false);

  const entrar = useCallback(async () => {
    if (busy) return; // sin doble envío (doble clic o Enter repetido)
    if (!email.trim() || !password) {
      setError({ tone: "error", title: "No pudimos iniciar sesión.", message: "Escribe tu correo y tu contraseña." });
      return;
    }
    setBusy(true);
    setError(null);
    Keyboard.dismiss();
    try {
      const res = await login(email.trim().toLowerCase(), password);
      if (!res?.token) throw Object.assign(new Error("sin token"), { status: 500 });
      // "Mantener mi sesión iniciada": desmarcada, el token no se persiste (solo vive en memoria).
      if (remember) await AuthStorage.set(res.token);
      else await AuthStorage.clear();
      setToken(res.token);
      const me = await apiAuth("/auth/me", "GET");
      setMe(me);
      setPassword("");
      router.replace(landingRouteFor(me) as any);
    } catch (e: any) {
      setPassword("");
      setError(errorFor(e?.status));
    } finally {
      setBusy(false);
    }
  }, [busy, email, password, remember, router, setMe, setToken]);

  const onEdit = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    if (error) setError(null);
  };

  const form = (
    <View style={{ width: "100%", maxWidth: 400, gap: space[5] }}>
      <View style={{ gap: space[1] }}>
        <Text accessibilityRole="header" aria-level={1} style={[type.h1, { color: color.text.primary }]}>Inicia sesión</Text>
        <Text style={[type.body, { color: color.text.muted }]}>Entra con el correo que registró tu administración.</Text>
      </View>
      {error && (
        <View testID="login-error">
          <Banner tone={error.tone} title={error.title} message={error.message} />
        </View>
      )}
      <TextField
        testID="login-email"
        label="Correo electrónico"
        kind="email"
        placeholder="nombre@correo.com"
        autoFocus
        autoComplete="email"
        textContentType="emailAddress"
        value={email}
        onChangeText={onEdit(setEmail)}
        returnKeyType="next"
      />
      <TextField
        testID="login-password"
        label="Contraseña"
        kind="password"
        autoComplete="current-password"
        textContentType="password"
        value={password}
        onChangeText={onEdit(setPassword)}
        onSubmitEditing={entrar}
        returnKeyType="go"
      />
      <Pressable
        testID="login-remember"
        onPress={() => setRemember((r) => !r)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: remember }}
        aria-checked={remember}
        style={(s: any) => [{ minHeight: layout.minTouch, flexDirection: "row", alignItems: "center", gap: space[3], alignSelf: "flex-start", borderRadius: radius.sm }, webFocus(!!s.focused)]}
      >
        <View style={{ width: 20, height: 20, borderRadius: 4, borderWidth: 2, borderColor: remember ? color.action.primary : color.border.control, backgroundColor: remember ? color.action.primary : color.bg.surface, alignItems: "center", justifyContent: "center" }}>
          {remember && <Ionicons name="checkmark" size={14} color={color.text.onPrimary} />}
        </View>
        <Text style={[type.body, { color: color.text.primary }]}>Mantener mi sesión iniciada</Text>
      </Pressable>
      <Button testID="login-submit" label="Iniciar sesión" onPress={entrar} loading={busy} loadingLabel="Entrando…" fullWidth />
      <View style={{ gap: space[2] }}>
        <Text style={[type.caption, { color: color.text.muted, textAlign: "center" }]}>
          ¿Eres condómino y no tienes cuenta? Pide tu invitación a la administración de tu condominio.
        </Text>
        <Text style={[type.caption, { color: color.text.muted, textAlign: "center" }]}>
          Al continuar aceptas los Términos de uso y el Aviso de privacidad
        </Text>
      </View>
    </View>
  );

  const head = <Head><title>Iniciar sesión · condomina</title></Head>;

  if (isMobile) {
    return (
      <View style={{ flex: 1, backgroundColor: color.bg.page }}>
        {head}
        <View style={{ height: 72, backgroundColor: color.bg.brand, justifyContent: "center", paddingHorizontal: space[6] }}>
          <Wordmark inverse />
        </View>
        <ScrollView contentContainerStyle={{ padding: space[6] }} keyboardShouldPersistTaps="handled">{form}</ScrollView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, flexDirection: "row", backgroundColor: color.bg.page }}>
      {head}
      <View style={{ width: "51%", backgroundColor: color.bg.brand, paddingVertical: space[12], paddingHorizontal: 56, justifyContent: "space-between", overflow: "hidden" }}>
        {/* Motivo decorativo de arcos (oculto a lectores de pantalla) */}
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
          style={{ position: "absolute", right: -120, bottom: -120, width: 420, height: 420 }}>
          {[420, 320, 220].map((d) => (
            <View key={d} style={{ position: "absolute", right: (420 - d) / 2, bottom: (420 - d) / 2, width: d, height: d, borderRadius: d / 2, borderWidth: 1, borderColor: color.text.onBrandMuted, opacity: 0.16 }} />
          ))}
        </View>
        <Wordmark inverse />
        <View style={{ gap: space[5], maxWidth: 480 }}>
          <Text style={[type.h1, { fontSize: 34, lineHeight: 42, color: color.text.onBrand }]}>La administración de tu condominio, clara y al día.</Text>
          <Text style={[type.body, { color: color.text.onBrandMuted }]}>
            Cuotas, estados de cuenta, reservas e incidencias en un solo lugar, para administradores y condóminos.
          </Text>
          <View style={{ gap: space[3] }}>
            {BENEFITS.map((b) => (
              <View key={b} style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
                <Ionicons name="checkmark-circle" size={20} color={color.text.onBrandMuted} />
                <Text style={[type.body, { color: color.text.onBrand }]}>{b}</Text>
              </View>
            ))}
          </View>
        </View>
        <Text style={[type.caption, { color: color.text.onBrandMuted }]}>© 2026 condomina · Hecho en México</Text>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center", padding: space[8] }} keyboardShouldPersistTaps="handled">
        {form}
      </ScrollView>
    </View>
  );
}
