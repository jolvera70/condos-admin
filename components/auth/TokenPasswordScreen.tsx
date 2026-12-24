// components/auth/TokenPasswordScreen.tsx
// S12-02 (Diseño §1.4) y S12-03 (§2.5): definir una contraseña desde el enlace del correo.
//  - mode "reset": /restablecer#t=…  ("Crea una contraseña nueva")
//  - mode "invite": /definir-contrasena#t=…  ("Te damos la bienvenida a condomina", con la casilla del aviso)
// El token se lee del FRAGMENTO y se quita de la barra al montar; nunca se muestra ni se registra. Vencido, usado o mal
// formado → un solo estado "ya no funciona" (no se distingue, para no dar pistas).
import { useRouter } from "expo-router";
import Head from "expo-router/head";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, Platform, Text, View } from "react-native";
import { AuthLayout, AuthStatus, TextLink } from "@/components/auth/AuthLayout";
import { PRIVACY_CONSENT_LABEL, PRIVACY_VERSION } from "@/content/avisoPrivacidad";
import { api } from "@/lib/api";
import { AuthStorage } from "@/lib/auth";
import { forgetToken, passwordServerMessage, readTokenFromHash, setLoginNotice } from "@/lib/authFlow";
import { PASSWORD_HELP, passwordProblem } from "@/lib/passwordPolicy";
import { useApp } from "@/lib/store";
import { Banner, Button, Checkbox, ErrorState, LoadingState, TextField, color, space, type } from "@/theme";

type Mode = "reset" | "invite";
type Info = { emailMasked?: string; orgName?: string | null; boardName?: string | null; unitIdentifier?: string | null };
type Phase = "loading" | "form" | "invalid" | "done" | "load-error";

const TEXT = {
  reset: {
    testID: "reset", head: "Nueva contraseña · condomina", title: "Crea una contraseña nueva", submit: "Guardar contraseña",
    pwdLabel: "Contraseña nueva", doneTitle: "Listo, tu contraseña cambió",
    doneText: "Por seguridad cerramos tu sesión en todos tus dispositivos. Inicia sesión con tu contraseña nueva.",
    invalidTitle: "Este enlace ya no funciona",
    invalidText: "Los enlaces para restablecer la contraseña vencen en 60 minutos y solo se pueden usar una vez. Pide uno nuevo.",
    saveError: "No pudimos guardar tu contraseña. Inténtalo de nuevo.",
  },
  invite: {
    testID: "set-password", head: "Define tu contraseña · condomina", title: "Te damos la bienvenida a condomina", submit: "Guardar y entrar",
    pwdLabel: "Contraseña", doneTitle: "Tu cuenta está lista",
    doneText: "Ya puedes iniciar sesión con tu correo y la contraseña que elegiste.",
    invalidTitle: "Esta invitación ya no funciona",
    invalidText: "Las invitaciones vencen en 72 horas y solo se pueden usar una vez. Si ya definiste tu contraseña, inicia sesión; si no, pide a tu administración que te reenvíe la invitación.",
    saveError: "No pudimos guardar tu contraseña. Inténtalo de nuevo.",
  },
} as const;

export function TokenPasswordScreen({ mode }: { mode: Mode }) {
  const t = TEXT[mode];
  const id = t.testID;
  const router = useRouter();
  const { token: session, logout } = useApp();
  const tokenRef = useRef<string | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [info, setInfo] = useState<Info>({});
  const [pwd, setPwd] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [privacy, setPrivacy] = useState(false);
  const [banner, setBanner] = useState<{ tone: "warning" | "error"; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [doneEmail, setDoneEmail] = useState<string | null>(null);

  const check = useCallback(async () => {
    const tok = tokenRef.current;
    if (!tok) { setPhase("invalid"); return; }
    setPhase("loading");
    try {
      const r = await api("/auth/password/token/check", "POST", { token: tok, purpose: mode === "reset" ? "RESET" : "INVITE" });
      setInfo(r ?? {});
      setPhase("form");
    } catch (e: any) {
      if (e?.status === 410 || e?.status === 404 || e?.status === 400) { forgetToken(); setPhase("invalid"); }
      else if (e?.status === 429) { setBanner({ tone: "warning", message: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." }); setPhase("load-error"); }
      else setPhase("load-error");
    }
  }, [mode]);

  // El router puede volver a escribir la URL con el fragmento al terminar de montar: se limpia en cada cambio de fase.
  useEffect(() => {
    if (phase === "loading" || Platform.OS !== "web" || typeof window === "undefined" || !window.location.hash) return;
    try { window.history.replaceState(window.history.state, "", window.location.pathname); } catch { /* sin history */ }
  }, [phase]);
  const readOnce = useRef(false);
  useEffect(() => {
    // Una sola lectura: la barra ya no tiene el token después (un segundo montaje en desarrollo no debe perderlo).
    if (!readOnce.current) { readOnce.current = true; tokenRef.current = readTokenFromHash(); }
    check();
  }, [check]);

  const validate = () => {
    const p = passwordProblem(pwd);
    const c = !p && pwd !== confirm ? "Las contraseñas no coinciden." : null;
    setPwdError(p);
    setConfirmError(c);
    return !p && !c;
  };

  const submit = async () => {
    if (busy) return;
    if (!validate()) return;
    if (mode === "invite" && !privacy) return;
    setBusy(true);
    setBanner(null);
    Keyboard.dismiss();
    try {
      if (mode === "reset") {
        await api("/auth/password/reset", "POST", { token: tokenRef.current, newPassword: pwd });
        setDoneEmail(null);
      } else {
        const r = await api("/auth/password/invite/accept", "POST", { token: tokenRef.current, newPassword: pwd, privacyVersion: PRIVACY_VERSION });
        setDoneEmail(r?.email ?? null);
      }
      tokenRef.current = null;
      forgetToken();
      setPwd(""); setConfirm("");
      // El servidor cerró las sesiones (reset sube accountVersion): la local también se cierra.
      if (session) { await AuthStorage.clear(); logout(); }
      setPhase("done");
    } catch (e: any) {
      if (e?.status === 400) setPwdError(passwordServerMessage(e?.message));
      else if (e?.status === 410 || e?.status === 404) { forgetToken(); setPhase("invalid"); }
      else if (e?.status === 429) setBanner({ tone: "warning", message: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." });
      else setBanner({ tone: "error", message: t.saveError });
    } finally {
      setBusy(false);
    }
  };

  const goLogin = () => {
    setLoginNotice({ email: doneEmail });
    router.replace("/login" as any);
  };

  const openPrivacy = () => {
    if (Platform.OS === "web" && typeof window !== "undefined") window.open("/aviso-de-privacidad", "_blank", "noopener");
    else router.push("/aviso-de-privacidad" as any);
  };

  const who = mode === "invite" ? (
    <Text style={[type.body, { color: color.text.secondary }]}>
      {info.orgName ? <Text style={[type.bodyStrong, { color: color.text.primary }]}>{info.orgName}</Text> : "Tu administración"}
      {" te dio acceso"}
      {info.unitIdentifier ? ` a ${info.unitIdentifier}${info.boardName ? `, ${info.boardName}` : ""}` : info.boardName ? ` a ${info.boardName}` : ""}
      {". Define tu contraseña para entrar"}
      {info.emailMasked ? <>{" con "}<Text style={[type.bodyStrong, { color: color.text.primary }]}>{info.emailMasked}</Text></> : null}
      {"."}
    </Text>
  ) : (
    <Text style={[type.body, { color: color.text.secondary }]}>
      {"Para la cuenta "}<Text style={[type.bodyStrong, { color: color.text.primary }]}>{info.emailMasked ?? ""}</Text>{"."}
    </Text>
  );

  let body: React.ReactNode;
  if (phase === "loading") {
    body = <View testID={`${id}-loading`}><LoadingState variant="fields" rows={2} /></View>;
  } else if (phase === "load-error") {
    body = (
      <View style={{ gap: space[4] }}>
        {banner && <Banner tone={banner.tone} message={banner.message} />}
        <ErrorState testID={`${id}-load-error`} message="No pudimos revisar el enlace." onRetry={check} />
      </View>
    );
  } else if (phase === "invalid") {
    body = (
      <AuthStatus testID={`${id}-invalid`} icon="time-outline" tone="warning" title={t.invalidTitle}>
        <Text style={[type.body, { color: color.text.secondary }]}>{t.invalidText}</Text>
        {mode === "reset" ? (
          <>
            <Button testID="reset-request-new" label="Pedir un enlace nuevo" fullWidth onPress={() => router.replace("/recuperar" as any)} />
            <TextLink label="Volver a iniciar sesión" onPress={() => router.replace("/login" as any)} />
          </>
        ) : (
          <>
            <Button testID="set-password-go-login" label="Iniciar sesión" fullWidth onPress={() => router.replace("/login" as any)} />
            <TextLink testID="set-password-forgot" label="¿Olvidaste tu contraseña?" onPress={() => router.replace("/recuperar" as any)} />
          </>
        )}
      </AuthStatus>
    );
  } else if (phase === "done") {
    body = (
      <AuthStatus testID={`${id}-done`} icon="checkmark-circle" tone="success" title={t.doneTitle}>
        <Text style={[type.body, { color: color.text.secondary }]}>{t.doneText}</Text>
        <Button testID={`${id}-go-login`} label="Iniciar sesión" fullWidth onPress={goLogin} />
      </AuthStatus>
    );
  } else {
    body = (
      <>
        <View style={{ gap: space[1] }}>
          <Text accessibilityRole="header" aria-level={1} style={[type.h1, { color: color.text.primary }]}>{t.title}</Text>
          {who}
        </View>
        {banner && <View testID={`${id}-error`}><Banner tone={banner.tone} message={banner.message} /></View>}
        <TextField testID={`${id}-password`} label={t.pwdLabel} kind="password" autoComplete="new-password" textContentType="newPassword"
          helperText={PASSWORD_HELP} value={pwd} errorText={pwdError ?? undefined} autoFocus
          onChangeText={(v) => { setPwd(v); if (pwdError) setPwdError(null); }}
          onBlur={() => pwd && setPwdError(passwordProblem(pwd))} />
        <TextField testID={`${id}-confirm`} label="Confirma la contraseña" kind="password" autoComplete="new-password" textContentType="newPassword"
          value={confirm} errorText={confirmError ?? undefined}
          onChangeText={(v) => { setConfirm(v); if (confirmError) setConfirmError(null); }}
          onBlur={() => confirm && setConfirmError(confirm !== pwd ? "Las contraseñas no coinciden." : null)}
          onSubmitEditing={submit} returnKeyType="go" />
        {mode === "invite" && (
          <View style={{ gap: space[1] }}>
            <Checkbox testID="set-password-privacy" checked={privacy} onChange={setPrivacy} label={PRIVACY_CONSENT_LABEL} />
            <TextLink testID="set-password-privacy-link" label="Leer el Aviso de privacidad" icon="open-outline" onPress={openPrivacy} />
          </View>
        )}
        <Button testID={`${id}-submit`} label={t.submit} loadingLabel="Guardando…" loading={busy} fullWidth
          disabled={mode === "invite" && !privacy} onPress={submit} />
      </>
    );
  }

  return (
    <>
      <Head>
        <title>{t.head}</title>
        <meta name="referrer" content="no-referrer" />
      </Head>
      <AuthLayout>
        <View testID={id} style={{ gap: space[5] }}>{body}</View>
      </AuthLayout>
    </>
  );
}
