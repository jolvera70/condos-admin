// components/units/ResidentAccessDialog.tsx — UI-PERSONAL V-1 (solo admin): crear la cuenta del condómino de una unidad.
// Separa lo que antes iba mezclado con los datos de la unidad. Paso 1: POST /user/users (rol CONDOMINO, contraseña
// temporal validada con passwordProblem, S3-17). Paso 2: PUT /board/units/{id} con residentUserId y committeeMember.
// Si falla el paso 2, "Reintentar" repite SOLO el paso 2 con el id ya creado.
import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Banner, Checkbox, Dialog, TextField, color, space, type } from "@/theme";
import { apiAuth } from "../../lib/api";
import { PASSWORD_HELP, passwordProblem } from "../../lib/passwordPolicy";
import { emailProblem, fullNameProblem } from "../../lib/people";
import type { UnitDto } from "../../lib/units";

export function ResidentAccessDialog({ unit, orgId, onClose, onDone }: {
  unit: UnitDto | null; orgId: string; onClose: () => void; onDone: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [committee, setCommittee] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [attempted, setAttempted] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!unit) return;
    setName(unit.ownerName ?? ""); setEmail(""); setPassword(""); setCommittee(false);
    setTouched({}); setAttempted(false); setCreatedId(null); setSaving(false); setError(null);
  }, [unit]);

  const cleanEmail = email.trim().toLowerCase();
  const problems = createdId ? {} : {
    name: fullNameProblem(name) ?? undefined,
    email: emailProblem(email, []) ?? undefined,
    password: (password ? passwordProblem(password, cleanEmail) : "Escribe la contraseña temporal.") ?? undefined,
  };
  const invalid = Object.values(problems).some(Boolean);
  const show = (k: "name" | "email" | "password") => (touched[k] || attempted ? (problems as any)[k] : undefined);
  const touch = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));

  const submit = async () => {
    setAttempted(true);
    if (!unit || invalid || saving) return;
    setSaving(true);
    setError(null);
    let userId = createdId;
    try {
      if (!userId) {
        const created: any = await apiAuth("/user/users", "POST", {
          fullName: name.replace(/\s+/g, " ").trim(), email: cleanEmail, orgId, role: "CONDOMINO", status: "ACTIVE",
          provisionAccount: true, tempPassword: password,
        });
        userId = created?.id ? String(created.id) : null;
        if (!userId) throw Object.assign(new Error("sin id"), { status: 500, step: 1 });
        setCreatedId(userId);
      }
    } catch (e: any) {
      console.warn("[ResidentAccessDialog] falló crear la cuenta", e?.status ?? "");
      setError(e?.status === 409 ? "Ya existe una cuenta con ese correo."
        : e?.status === 403 ? "No tienes permiso para hacer este cambio."
          : e?.status === 400 ? "Revisa el nombre, el correo y la contraseña: el servidor no los aceptó." : "No pudimos crear la cuenta. Inténtalo de nuevo.");
      setSaving(false);
      return;
    }
    try {
      await apiAuth(`/board/units/${encodeURIComponent(unit.id)}`, "PUT", {
        identifier: unit.identifier, ownerName: unit.ownerName || undefined, residentUserId: userId, committeeMember: committee,
      });
      onDone();
    } catch (e: any) {
      console.warn("[ResidentAccessDialog] falló vincular la cuenta", e?.status ?? "");
      setError("La cuenta se creó, pero no pudimos vincularla a la unidad. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog visible={!!unit} scrollable testID="unit-access-dialog" title={unit ? `Dar acceso a ${unit.identifier ?? "la unidad"}` : ""} onClose={onClose}
      primary={{ label: createdId ? "Reintentar" : "Crear acceso", onPress: submit, loading: saving, disabled: invalid && attempted, testID: "unit-access-submit" }}
      secondary={{ label: "Cancelar", onPress: onClose }}>
      <View style={{ gap: space[4] }}>
        {error ? <Banner tone="error" message={error} testID="unit-access-error" /> : null}
        <Text style={[type.body, { color: color.text.secondary }]}>
          Creamos la cuenta del condómino con una contraseña temporal. Compártela por un medio seguro: se le pedirá cambiarla al entrar.
        </Text>
        <TextField label="Nombre completo" required testID="unit-access-name" value={name} onChangeText={setName} onBlur={touch("name")}
          errorText={show("name")} maxLength={80} editable={!createdId} disabled={!!createdId} />
        <TextField label="Correo" kind="email" required testID="unit-access-email" value={email} onChangeText={setEmail} onBlur={touch("email")}
          errorText={show("email")} disabled={!!createdId} />
        <TextField label="Contraseña temporal" kind="password" required testID="unit-access-password" value={password} onChangeText={setPassword}
          onBlur={touch("password")} errorText={show("password")} helperText={PASSWORD_HELP} disabled={!!createdId} />
        <Checkbox testID="unit-access-committee" checked={committee} onChange={setCommittee} label="Forma parte del comité de vigilancia"
          description="Verá las finanzas del condominio con la etiqueta de comité." />
      </View>
    </Dialog>
  );
}
