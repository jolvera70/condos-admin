// app/(auth)/recuperar.tsx
// S12-02 (Diseño §1.3): "¿Olvidaste tu contraseña?". La respuesta del servidor es SIEMPRE la misma (202) exista o no
// el correo, y la pantalla muestra exactamente el mismo estado "Revisa tu correo" en ambos casos.
import { useRouter } from "expo-router";
import Head from "expo-router/head";
import React, { useEffect, useRef, useState } from "react";
import { Keyboard, Text, View } from "react-native";
import { AuthLayout, AuthStatus, TextLink } from "@/components/auth/AuthLayout";
import { api } from "@/lib/api";
import { takePrefillEmail } from "@/lib/authFlow";
import { Banner, Button, TextField, color, space, type } from "@/theme";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_SECONDS = 60;

export function emailFieldProblem(email: string): string | null {
  const e = email.trim();
  if (!e) return "Escribe tu correo.";
  if (!EMAIL_RE.test(e)) return "Escribe un correo válido.";
  return null;
}

type Err = { tone: "warning" | "error"; title?: string; message: string } | null;

export default function Recuperar() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<Err>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const e = takePrefillEmail();
    if (e) setEmail(e);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, []);

  const startCountdown = () => {
    setWait(RESEND_SECONDS);
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => setWait((w) => {
      if (w <= 1 && timer.current) { clearInterval(timer.current); timer.current = null; }
      return Math.max(0, w - 1);
    }), 1000);
  };

  const send = async () => {
    if (busy) return;
    const problem = emailFieldProblem(email);
    setFieldError(problem);
    if (problem) return;
    const e = email.trim().toLowerCase();
    setBusy(true);
    setError(null);
    Keyboard.dismiss();
    try {
      await api("/auth/password/forgot", "POST", { email: e });
      setSentTo(e);
      startCountdown();
    } catch (err: any) {
      if (err?.status === 429) setError({ tone: "warning", message: "Hiciste demasiadas solicitudes. Espera unos minutos e inténtalo de nuevo." });
      else setError({ tone: "error", title: "No pudimos enviar la solicitud.", message: "Revisa tu conexión e inténtalo de nuevo." });
    } finally {
      setBusy(false);
    }
  };

  const back = <TextLink testID="forgot-back" label="Volver a iniciar sesión" icon="chevron-back" onPress={() => router.replace("/login" as any)} />;
  const mmss = `0:${String(wait).padStart(2, "0")}`;

  return (
    <>
      <Head><title>Recuperar contraseña · condomina</title></Head>
      <AuthLayout>
        <View testID="forgot" style={{ gap: space[5] }}>
          {back}
          {error && (
            <View testID="forgot-error"><Banner tone={error.tone} title={error.title} message={error.message} /></View>
          )}
          {sentTo ? (
            <AuthStatus testID="forgot-sent" icon="mail-unread-outline" tone="info" title="Revisa tu correo">
              <Text style={[type.body, { color: color.text.secondary }]}>
                Si <Text style={[type.bodyStrong, { color: color.text.primary }]}>{sentTo}</Text> está registrado en condomina, en unos minutos recibirás un enlace para restablecer tu contraseña. El enlace vence en 60 minutos.
              </Text>
              <Text style={[type.caption, { color: color.text.muted }]}>
                ¿No te llegó? Revisa la carpeta de spam o correo no deseado. Si tu administración registró otro correo, pídele que lo confirme.
              </Text>
              <Button testID="forgot-resend" variant="secondary" fullWidth disabled={wait > 0} loading={busy} loadingLabel="Enviando…"
                label={wait > 0 ? `Enviar de nuevo (${mmss})` : "Enviar de nuevo"} onPress={send} />
            </AuthStatus>
          ) : (
            <>
              <View style={{ gap: space[1] }}>
                <Text accessibilityRole="header" aria-level={1} style={[type.h1, { color: color.text.primary }]}>Recupera tu contraseña</Text>
                <Text style={[type.body, { color: color.text.secondary }]}>
                  Escribe el correo con el que entras a condomina. Te enviaremos un enlace para crear una contraseña nueva.
                </Text>
              </View>
              <TextField testID="forgot-email" label="Correo electrónico" kind="email" placeholder="nombre@correo.com" autoFocus
                autoComplete="email" textContentType="emailAddress" value={email} errorText={fieldError ?? undefined}
                onChangeText={(v) => { setEmail(v); if (fieldError) setFieldError(null); if (error) setError(null); }}
                onBlur={() => email && setFieldError(emailFieldProblem(email))}
                onSubmitEditing={send} returnKeyType="send" />
              <Button testID="forgot-submit" label="Enviar enlace" loadingLabel="Enviando…" loading={busy} onPress={send} fullWidth />
            </>
          )}
        </View>
      </AuthLayout>
    </>
  );
}
