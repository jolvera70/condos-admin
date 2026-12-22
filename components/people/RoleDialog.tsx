// components/people/RoleDialog.tsx — UI-USUARIOS (§B3.6): cambiar el rol de una persona del personal, con
// confirmación. Solo los roles de personal asignables; nunca Personal ↔ Condómino. Cambiar el Select no envía nada.
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { Banner, Dialog, Select, roleLabel, space } from "@/theme";
import { apiAuth } from "../../lib/api";
import { ROLE_HELP } from "../../lib/people";
import type { Role } from "../../lib/rbac";

export function RoleDialog({ person, orgId, roles, onClose, onChanged }: {
  person: { id: string; name: string; role: Role | null } | null; orgId: string; roles: Role[];
  onClose: () => void; onChanged: (role: Role) => void;
}) {
  const [role, setRole] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!person) return;
    setRole(person.role ?? ""); setSaving(false); setServerError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [person?.id]); // solo al abrir para otra persona (el objeto se rehace en cada render)

  const submit = async () => {
    if (!person || !role || role === person.role || saving) return;
    setSaving(true);
    setServerError(null);
    try {
      await apiAuth(`/user/users/${encodeURIComponent(person.id)}/orgs/${encodeURIComponent(orgId)}/role`, "PATCH", { role });
      onChanged(role as Role);
    } catch (e: any) {
      console.warn("[RoleDialog] falló cambiar rol", e?.status ?? "", e?.message ?? e);
      setServerError(e?.status === 403 ? "No tienes permiso para asignar ese rol." : "No pudimos cambiar el rol. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog visible={!!person} testID="user-role-dialog" title={person ? `Cambiar rol de ${person.name}` : ""} onClose={onClose}
      primary={{ label: "Cambiar rol", onPress: submit, loading: saving, disabled: !role || role === person?.role, testID: "user-role-submit" }}
      secondary={{ label: "Cancelar", onPress: onClose, testID: "user-role-cancel" }}>
      <View style={{ gap: space[4] }}>
        {serverError ? <Banner tone="error" message={serverError} testID="user-role-error" /> : null}
        <Select label="Nuevo rol" testID="user-role-select" value={role} onChange={setRole}
          options={roles.map((r) => ({ value: r, label: roleLabel(r) }))} helperText={ROLE_HELP[role]} />
      </View>
    </Dialog>
  );
}
