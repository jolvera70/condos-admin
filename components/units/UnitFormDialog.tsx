// components/units/UnitFormDialog.tsx — UI-PERSONAL V-1: agregar (los dos roles) y editar (admin) una unidad. Los datos
// de la unidad van separados del acceso del condómino (ResidentAccessDialog). S10-03: al editar ya NO se manda
// residentUserId (las personas con acceso se dan y quitan con /residents); así un formulario abierto no devuelve el
// acceso a alguien a quien otra persona se lo acaba de quitar.
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { Banner, Checkbox, Dialog, TextField, space } from "@/theme";
import { apiAuth } from "../../lib/api";
import { IDENTIFIER_MAX, UnitDto, identifierProblem, residentIds } from "../../lib/units";
import type { StaffMode } from "../../lib/staffPermissions";

export function UnitFormDialog({ visible, editing, boardId, all, mode, onClose, onSaved }: {
  visible: boolean; editing: UnitDto | null; boardId: string; all: UnitDto[]; mode: StaffMode;
  onClose: () => void; onSaved: (edited: boolean, created?: UnitDto) => void;
}) {
  const [identifier, setIdentifier] = useState("");
  const [owner, setOwner] = useState("");
  const [committee, setCommittee] = useState(false);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    setIdentifier(editing?.identifier ?? ""); setOwner(editing?.ownerName ?? ""); setCommittee(!!editing?.committeeMember);
    setTouched(false); setSaving(false); setError(null);
  }, [visible, editing]);

  const problem = identifierProblem(identifier, all, editing?.id);
  const unchanged = !!editing && identifier.trim() === (editing.identifier ?? "") && owner.trim() === (editing.ownerName ?? "") && committee === !!editing.committeeMember;
  const hasAccess = residentIds(editing).length > 0;

  const submit = async () => {
    setTouched(true);
    if (problem || unchanged || saving) return;
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await apiAuth(`/board/units/${encodeURIComponent(editing.id)}`, "PUT", {
          identifier: identifier.trim(), ownerName: owner.trim() || undefined, committeeMember: hasAccess ? committee : false,
        });
        onSaved(true);
      } else {
        const created: any = await apiAuth(`/board/boards/${encodeURIComponent(boardId)}/units`, "POST", { identifier: identifier.trim(), ownerName: owner.trim() || undefined });
        onSaved(false, created?.id ? { ...created, id: String(created.id) } : undefined);
      }
    } catch (e: any) {
      console.warn("[UnitFormDialog] falló guardar", e?.status ?? "");
      setError(e?.status === 403 ? "No tienes permiso para hacer este cambio."
        : e?.status === 400 || e?.status === 409 ? "Ya existe una unidad con ese identificador en este condominio." : "No pudimos guardar. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog visible={visible} testID="unit-form" title={editing ? `Editar ${editing.identifier ?? "unidad"}` : "Agregar unidad"} onClose={onClose}
      primary={{ label: editing ? "Guardar cambios" : "Agregar unidad", onPress: submit, loading: saving, disabled: (touched && !!problem) || unchanged, testID: "unit-form-submit" }}
      secondary={{ label: "Cancelar", onPress: onClose }}>
      <View style={{ gap: space[4] }}>
        {error ? <Banner tone="error" message={error} testID="unit-form-error" /> : null}
        <TextField label="Identificador" required testID="unit-form-identifier" value={identifier} onChangeText={setIdentifier} maxLength={IDENTIFIER_MAX}
          onBlur={() => setTouched(true)} errorText={touched ? problem ?? undefined : undefined} placeholder="Ej. Casa 12, Depto 4B" />
        <TextField label="Propietario (opcional)" testID="unit-form-owner" value={owner} onChangeText={setOwner} maxLength={100} />
        {mode === "admin" && hasAccess ? (
          <Checkbox testID="unit-form-committee" checked={committee} onChange={setCommittee} label="Forma parte del comité de vigilancia"
            description="Verá las finanzas del condominio con la etiqueta de comité." />
        ) : null}
        {mode === "operativo" ? <Banner tone="info" message="El acceso del condómino lo da la administración desde Condominios › Unidades." /> : null}
      </View>
    </Dialog>
  );
}
