// components/people/InviteDialog.tsx — UI-USUARIOS (§B3.6): invitar a personal (supervisores y operativos). Solo
// ofrece los roles de personal que el servidor deja asignar (allowedRoleOptionsFor). Valida nombre y correo (formato,
// minúsculas y que no tenga acceso ya).
// S12-03 (Diseño §2.2): ya NO hay contraseña temporal: se envía un correo para que la persona defina la suya (72 h).
// Si la cuenta se crea pero el correo falla, el Dialog lo dice y "Reintentar envío" reenvía SIN repetir el alta.
import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Banner, Dialog, Select, TextField, color, roleLabel, space, type } from "@/theme";
import { apiAuth } from "../../lib/api";
import { ROLE_HELP, emailProblem, fullNameProblem } from "../../lib/people";
import type { Role } from "../../lib/rbac";

export const INVITE_INTRO = "Le enviaremos un correo a esta persona para que defina su contraseña y entre a condomina. El enlace vence en 72 horas.";

export function InviteDialog({ visible, orgId, orgName, roles, people, onClose, onInvited, onCreatedWithoutMail, initial, roleLocked, title = "Invitar persona" }: {
  visible: boolean; orgId: string; orgName?: string | null; roles: Role[]; people: { id: string; email: string }[];
  /** UI-SUPERADMIN (§3.5): datos ya escritos (p. ej. el correo de contacto de la empresa recién creada). */
  initial?: { name?: string; email?: string };
  /** UI-SUPERADMIN: con un solo rol, se muestra fijo ("Administrador") en lugar del selector. */
  roleLocked?: boolean;
  title?: string;
  onClose: () => void;
  /** La invitación salió (recibe el correo para el Toast). */
  onInvited: (email: string) => void;
  /** La cuenta se creó pero el correo no salió (para refrescar la lista con "Invitación pendiente"). */
  onCreatedWithoutMail?: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  /** Cuenta creada sin correo enviado: id para reintentar solo el envío. */
  const [pending, setPending] = useState<{ id: string; email: string } | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setName(initial?.name ?? ""); setEmail(initial?.email ?? ""); setTouched({}); setServerError(null); setSaving(false); setPending(null); setRetryError(null);
    setRole(roles.includes("OPERATIVO") ? "OPERATIVO" : roles[0] ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, roles]);

  const cleanEmail = email.trim().toLowerCase();
  const problems = { name: fullNameProblem(name), email: emailProblem(email, people) };
  const invalid = !!(problems.name || problems.email || !role);
  const show = (k: keyof typeof problems) => (touched[k] ? problems[k] ?? undefined : undefined);
  const touch = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));

  const submit = async () => {
    setTouched({ name: true, email: true });
    if (invalid || saving) return;
    setSaving(true);
    setServerError(null);
    const fullName = name.replace(/\s+/g, " ").trim();
    try {
      const res: any = await apiAuth("/user/users", "POST", {
        fullName, email: cleanEmail, orgId, role, status: "ACTIVE", provisionAccount: true, sendInvite: true,
        ...(orgName ? { orgName } : {}),
      });
      if (res?.invite?.sent === false && res?.id) {
        setPending({ id: String(res.id), email: cleanEmail });
        onCreatedWithoutMail?.();
      } else {
        onInvited(cleanEmail);
      }
    } catch (e: any) {
      console.warn("[InviteDialog] falló invitar", e?.status ?? "");
      setServerError(e?.status === 409 ? "Este correo ya tiene una cuenta en condomina."
        : e?.status === 403 ? "No tienes permiso para invitar con ese rol."
          : e?.status === 400 ? "Revisa los datos e inténtalo de nuevo."
            : "No pudimos dar acceso a esta persona. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const retry = async () => {
    if (!pending || saving) return;
    setSaving(true);
    setRetryError(null);
    try {
      await apiAuth(`/user/users/${encodeURIComponent(pending.id)}/invite`, "POST", orgName ? { orgName } : {});
      onInvited(pending.email);
    } catch (e: any) {
      console.warn("[InviteDialog] falló reintentar el envío", e?.status ?? "");
      setRetryError(e?.status === 429 ? "Ya enviamos varias invitaciones a esta persona. Espera unos minutos."
        : "No pudimos enviar el correo. Inténtalo más tarde.");
    } finally {
      setSaving(false);
    }
  };

  if (pending) {
    return (
      <Dialog visible={visible} testID="users-invite-dialog" title={title} onClose={onClose}
        primary={{ label: "Reintentar envío", onPress: retry, loading: saving, testID: "users-invite-retry" }}
        secondary={{ label: "Cerrar", onPress: onClose, testID: "users-invite-close" }}>
        <View style={{ gap: space[3] }}>
          <Banner tone="warning" testID="users-invite-mail-failed" title="La cuenta se creó, pero no pudimos enviar el correo."
            message="Puedes reenviar la invitación más tarde desde el menú de la persona. Si el problema sigue, avisa a soporte." />
          {retryError ? <Banner tone="error" message={retryError} testID="users-invite-retry-error" /> : null}
        </View>
      </Dialog>
    );
  }

  return (
    <Dialog visible={visible} testID="users-invite-dialog" title={title} onClose={onClose}
      primary={{ label: saving ? "Enviando…" : "Enviar invitación", onPress: submit, loading: saving, disabled: invalid, testID: "users-invite-submit" }}
      secondary={{ label: "Cancelar", onPress: onClose, testID: "users-invite-cancel" }}>
      <View style={{ gap: space[4] }}>
        <Text style={[type.body, { color: color.text.secondary }]}>{INVITE_INTRO}</Text>
        {serverError ? <Banner tone="error" message={serverError} testID="users-invite-error" /> : null}
        <TextField label="Nombre completo" required testID="users-invite-name" value={name} onChangeText={setName}
          onBlur={touch("name")} errorText={show("name")} maxLength={100} />
        <TextField label="Correo" kind="email" required testID="users-invite-email" value={email} onChangeText={setEmail}
          onBlur={touch("email")} errorText={show("email")} placeholder="nombre@empresa.com" />
        {roleLocked && roles.length === 1 ? (
          <TextField label="Rol" testID="users-invite-role" value={roleLabel(roles[0])} disabled helperText={ROLE_HELP[roles[0]]} />
        ) : (
          <Select label="Rol" required testID="users-invite-role" value={role} onChange={setRole}
            options={roles.map((r) => ({ value: r, label: roleLabel(r) }))} helperText={ROLE_HELP[role]} />
        )}
      </View>
    </Dialog>
  );
}
