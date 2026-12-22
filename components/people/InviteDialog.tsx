// components/people/InviteDialog.tsx — UI-USUARIOS (§B3.6): invitar a personal (supervisores y operativos). Solo
// ofrece los roles de personal que el servidor deja asignar (allowedRoleOptionsFor). Valida nombre, correo (formato,
// minúsculas y que no tenga acceso ya) y la contraseña temporal con la política D9 antes de enviar.
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { Banner, Dialog, Select, TextField, roleLabel, space } from "@/theme";
import { apiAuth } from "../../lib/api";
import { passwordProblem } from "../../lib/passwordPolicy";
import { ROLE_HELP, emailProblem, fullNameProblem } from "../../lib/people";
import type { Role } from "../../lib/rbac";

export function InviteDialog({ visible, orgId, roles, people, onClose, onInvited }: {
  visible: boolean; orgId: string; roles: Role[]; people: { id: string; email: string }[];
  onClose: () => void; onInvited: (name: string) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("");
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setName(""); setEmail(""); setPassword(""); setTouched({}); setServerError(null); setSaving(false);
    setRole(roles.includes("OPERATIVO") ? "OPERATIVO" : roles[0] ?? "");
  }, [visible, roles]);

  const cleanEmail = email.trim().toLowerCase();
  const problems = {
    name: fullNameProblem(name),
    email: emailProblem(email, people),
    password: password ? passwordProblem(password, cleanEmail) : "Escribe una contraseña temporal.",
  };
  const invalid = !!(problems.name || problems.email || problems.password || !role);
  const show = (k: keyof typeof problems) => (touched[k] ? problems[k] ?? undefined : undefined);
  const touch = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));

  const submit = async () => {
    setTouched({ name: true, email: true, password: true });
    if (invalid || saving) return;
    setSaving(true);
    setServerError(null);
    const fullName = name.replace(/\s+/g, " ").trim();
    try {
      await apiAuth("/user/users", "POST", {
        fullName, email: cleanEmail, orgId, role, status: "ACTIVE", provisionAccount: true, tempPassword: password,
      });
      onInvited(fullName);
    } catch (e: any) {
      console.warn("[InviteDialog] falló invitar", e?.status ?? "", e?.message ?? e);
      setServerError(e?.status === 409 ? "Este correo ya tiene una cuenta en condomina."
        : e?.status === 403 ? "No tienes permiso para invitar con ese rol."
          : e?.status === 400 ? "Revisa los datos e inténtalo de nuevo."
            : "No pudimos dar acceso a esta persona. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog visible={visible} testID="users-invite-dialog" title="Invitar persona" onClose={onClose}
      primary={{ label: "Invitar", onPress: submit, loading: saving, disabled: invalid, testID: "users-invite-submit" }}
      secondary={{ label: "Cancelar", onPress: onClose, testID: "users-invite-cancel" }}>
      <View style={{ gap: space[4] }}>
        {serverError ? <Banner tone="error" message={serverError} testID="users-invite-error" /> : null}
        <TextField label="Nombre completo" required testID="users-invite-name" value={name} onChangeText={setName}
          onBlur={touch("name")} errorText={show("name")} maxLength={100} />
        <TextField label="Correo" kind="email" required testID="users-invite-email" value={email} onChangeText={setEmail}
          onBlur={touch("email")} errorText={show("email")} placeholder="nombre@empresa.com" />
        <Select label="Rol" required testID="users-invite-role" value={role} onChange={setRole}
          options={roles.map((r) => ({ value: r, label: roleLabel(r) }))} helperText={ROLE_HELP[role]} />
        <TextField label="Contraseña temporal" kind="password" required testID="users-invite-password" value={password}
          onChangeText={setPassword} onBlur={touch("password")} errorText={show("password")}
          helperText="Compártela por un medio seguro. Podrá cambiarla después de entrar." />
      </View>
    </Dialog>
  );
}
