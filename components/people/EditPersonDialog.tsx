// components/people/EditPersonDialog.tsx — UI-USUARIOS (§B3.6): editar nombre y correo y restablecer la contraseña.
// Orden: (1) PUT /user/users/{id} con SOLO {fullName} si cambió; (2) PATCH /auth/users/{id}/email si cambió el correo
// (auth-api ya lo propaga a user-api, así no quedan a medias); (3) PATCH /auth/users/{id}/password si se escribió.
// Si un paso falla, el Dialog sigue abierto y dice qué sí se guardó; un reintento no repite lo ya guardado.
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { Banner, Button, Dialog, TextField, space } from "@/theme";
import { apiAuth } from "../../lib/api";
import { PASSWORD_HELP, passwordProblem } from "../../lib/passwordPolicy";
import { emailProblem, fullNameProblem } from "../../lib/people";

type Step = "name" | "email" | "password";
const WHAT: Record<Step, string> = { name: "el nombre", email: "el correo", password: "la contraseña" };

export function EditPersonDialog({ person, people, onClose, onSaved, onPartial, allowSetPassword = true }: {
  person: { id: string; name: string; email: string } | null;
  /** UI-SUPERADMIN (§4, ARQ-77): en false no existe el campo de contraseña ni el paso 3 (el superadmin manda un enlace). */
  allowSetPassword?: boolean;
  people: { id: string; email: string }[];
  onClose: () => void;
  onSaved: () => void;
  /** Algo se guardó y algo no: recargar la lista sin cerrar. */
  onPartial: () => void;
}) {
  const [base, setBase] = useState({ name: "", email: "" });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!person) return;
    setBase({ name: person.name, email: person.email.toLowerCase() });
    setName(person.name); setEmail(person.email); setPassword(""); setShowPassword(false);
    setTouched({}); setSaving(false); setServerError(null);
  }, [person]);

  const cleanName = name.replace(/\s+/g, " ").trim();
  const cleanEmail = email.trim().toLowerCase();
  const nameChanged = cleanName !== base.name;
  const emailChanged = cleanEmail !== base.email;
  const problems = {
    name: fullNameProblem(name),
    email: emailProblem(email, people, person?.id),
    password: password ? passwordProblem(password, cleanEmail) : null,
  };
  const invalid = !!(problems.name || problems.email || problems.password);
  const changed = nameChanged || emailChanged || !!password;
  const touch = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));
  const show = (k: keyof typeof problems) => (touched[k] ? problems[k] ?? undefined : undefined);

  const submit = async () => {
    setTouched({ name: true, email: true, password: true });
    if (!person || invalid || !changed || saving) return;
    setSaving(true);
    setServerError(null);
    const done: Step[] = [];
    let step: Step = "name";
    try {
      if (nameChanged) {
        await apiAuth(`/user/users/${encodeURIComponent(person.id)}`, "PUT", { fullName: cleanName });
        done.push("name");
        setBase((b) => ({ ...b, name: cleanName }));
      }
      step = "email";
      if (emailChanged) {
        await apiAuth(`/auth/users/${encodeURIComponent(person.id)}/email`, "PATCH", { newEmail: cleanEmail });
        done.push("email");
        setBase((b) => ({ ...b, email: cleanEmail }));
      }
      step = "password";
      if (password && allowSetPassword) {
        await apiAuth(`/auth/users/${encodeURIComponent(person.id)}/password`, "PATCH", { newPassword: password });
        done.push("password");
        setPassword("");
      }
      onSaved();
    } catch (e: any) {
      console.warn("[EditPersonDialog] falló guardar", step, e?.status ?? "", e?.message ?? e);
      const reason = e?.status === 409 && step === "email" ? "ya lo usa otra cuenta."
        : e?.status === 403 ? "no tienes permiso para cambiarlo."
          : "inténtalo de nuevo.";
      if (done.length === 0 && e?.status === 403) setServerError("No tienes permiso para editar a esta persona.");
      else if (done.length === 0) setServerError(`No se guardó ${WHAT[step]}: ${reason}`);
      else setServerError(`Se guardó ${done.map((d) => WHAT[d]).join(" y ")}, pero no ${WHAT[step]}: ${reason}`);
      if (done.length) onPartial();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog visible={!!person} testID="user-edit-dialog" title={person ? `Editar datos de ${person.name || person.email}` : ""} onClose={onClose}
      primary={{ label: "Guardar cambios", onPress: submit, loading: saving, disabled: invalid || !changed, testID: "user-edit-submit" }}
      secondary={{ label: "Cancelar", onPress: onClose, testID: "user-edit-cancel" }}>
      <View style={{ gap: space[4] }}>
        {serverError ? <Banner tone="error" message={serverError} testID="user-edit-error" /> : null}
        <TextField label="Nombre completo" required testID="user-edit-name" value={name} onChangeText={setName}
          onBlur={touch("name")} errorText={show("name")} maxLength={100} />
        <TextField label="Correo" kind="email" required testID="user-edit-email" value={email} onChangeText={setEmail}
          onBlur={touch("email")} errorText={show("email")} helperText="Con este correo entra a condomina." />
        {!allowSetPassword ? null : showPassword ? (
          <TextField label="Nueva contraseña (opcional)" kind="password" testID="user-edit-password" value={password}
            onChangeText={setPassword} onBlur={touch("password")} errorText={password ? show("password") : undefined}
            helperText={`${PASSWORD_HELP} Compártela por un medio seguro.`} />
        ) : (
          <Button testID="user-edit-reset-password" label="Restablecer contraseña" icon="key-outline" variant="ghost"
            onPress={() => setShowPassword(true)} />
        )}
      </View>
    </Dialog>
  );
}
