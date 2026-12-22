// components/boards/BoardFormDialog.tsx — UI-CONDOMINIOS (§A3.5): alta y edición de un condominio en un Dialog del
// tema. Nombre validado (3–80, sin duplicados contra activos y archivados), descripción opcional (máx. 200) y
// supervisor (solo ADMINISTRADOR/SUPERADMIN; S7-05). La lista de supervisores se pide al abrir. El cuerpo del PUT es
// el mismo de antes (supervisorUserId "" quita al supervisor). Nunca se muestra e.message del servidor.
import React, { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { Banner, Dialog, Select, TextField, space } from "@/theme";
import { apiAuth } from "../../lib/api";
import { BoardItem, DESCRIPTION_MAX, NAME_MAX, nameProblem } from "../../lib/boards";

type SupervisorOpt = { id: string; label: string };

export function BoardFormDialog({ visible, board, boards, orgId, canAssignSupervisor, onClose, onSaved }: {
  visible: boolean;
  /** null = alta; un condominio = edición. */
  board: BoardItem | null;
  /** Todos los condominios (activos y archivados) para detectar nombres repetidos. */
  boards: BoardItem[];
  orgId: string;
  canAssignSupervisor: boolean;
  onClose: () => void;
  onSaved: (kind: "created" | "updated") => void;
}) {
  const editing = !!board;
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [supervisorId, setSupervisorId] = useState("");
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [supervisors, setSupervisors] = useState<SupervisorOpt[] | null>(null);
  const [supervisorsFailed, setSupervisorsFailed] = useState(false);

  // Al abrir: valores iniciales y, solo para quien asigna supervisor, la lista de supervisores.
  useEffect(() => {
    if (!visible) return;
    setName(board?.name ?? "");
    setDescription(board?.description ?? "");
    setSupervisorId(board?.supervisorUserId ?? "");
    setTouched(false);
    setSaving(false);
    setServerError(null);
    if (!canAssignSupervisor) return;
    let alive = true;
    setSupervisors(null);
    setSupervisorsFailed(false);
    (async () => {
      try {
        const raw: any = await apiAuth(`/user/users?orgId=${encodeURIComponent(orgId)}&role=SUPERVISOR&status=ACTIVE`, "GET");
        const list: any[] = Array.isArray(raw) ? raw : raw?.content ?? [];
        if (alive) setSupervisors(list.filter((u) => u?.id).map((u) => ({ id: String(u.id), label: String(u.fullName ?? "").trim() || String(u.email ?? "") })));
      } catch (e: any) {
        console.warn("[BoardFormDialog] falló user/users", e?.status ?? "", e?.message ?? e);
        if (alive) { setSupervisors([]); setSupervisorsFailed(true); }
      }
    })();
    return () => { alive = false; };
  }, [visible, board, canAssignSupervisor, orgId]);

  const cleanName = name.replace(/\s+/g, " ").trim();
  const cleanDescription = description.trim();
  const problem = nameProblem(name, boards, board?.id);

  // El supervisor actual siempre es una opción, aunque la lista no haya cargado (para no borrarlo al guardar).
  const options = useMemo(() => {
    const list = [...(supervisors ?? [])];
    if (board?.supervisorUserId && !list.some((s) => s.id === board.supervisorUserId)) {
      list.unshift({ id: board.supervisorUserId, label: board.supervisorName || "Supervisor actual" });
    }
    return [{ value: "", label: "Sin supervisor" }, ...list.map((s) => ({ value: s.id, label: s.label }))];
  }, [supervisors, board]);
  const supervisorLabel = options.find((o) => o.value === supervisorId && o.value !== "")?.label ?? "";

  const changed = !editing || cleanName !== board!.name || cleanDescription !== (board!.description ?? "")
    || (canAssignSupervisor && supervisorId !== (board!.supervisorUserId ?? ""));

  const supervisorHelp = supervisorsFailed ? "No pudimos cargar los supervisores. Puedes asignarlo después."
    : supervisors && supervisors.length === 0 && !board?.supervisorUserId ? "Aún no tienes supervisores. Invítalos desde Usuarios."
      : supervisors === null ? "Cargando supervisores…"
        : "Verá este condominio y podrá dar seguimiento a sus tareas.";

  const submit = async () => {
    setTouched(true);
    if (problem || !changed || saving) return;
    setSaving(true);
    setServerError(null);
    try {
      if (!editing) {
        await apiAuth(`/board/boards`, "POST", {
          orgId,
          name: cleanName,
          description: cleanDescription || undefined,
          ...(canAssignSupervisor && supervisorId ? { supervisorUserId: supervisorId, supervisorName: supervisorLabel } : {}),
        });
      } else {
        await apiAuth(`/board/boards/${encodeURIComponent(board!.id)}`, "PUT", {
          name: cleanName,
          description: cleanDescription || undefined,
          ...(canAssignSupervisor
            ? { supervisorUserId: supervisorId, supervisorName: supervisorId ? supervisorLabel : "" } // "" = quitar supervisor
            : {}),
        });
      }
      onSaved(editing ? "updated" : "created");
    } catch (e: any) {
      console.warn("[BoardFormDialog] falló guardar", e?.status ?? "", e?.message ?? e);
      setServerError(e?.status === 400 || e?.status === 409 ? "Ya existe un condominio con ese nombre."
        : e?.status === 403 ? "No tienes permiso para hacer este cambio."
          : "No pudimos guardar el condominio. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog visible={visible} testID="board-form" onClose={onClose}
      title={editing ? `Editar ${board!.name}` : "Nuevo condominio"}
      primary={{ label: editing ? "Guardar cambios" : "Crear condominio", onPress: submit, loading: saving,
        disabled: !!problem || !changed, testID: "board-form-submit" }}
      secondary={{ label: "Cancelar", onPress: onClose, testID: "board-form-cancel" }}>
      <View style={{ gap: space[4] }}>
        {serverError ? <Banner tone="error" message={serverError} testID="board-form-error" /> : null}
        <TextField label="Nombre" required testID="board-form-name" value={name} maxLength={NAME_MAX + 20}
          onChangeText={setName} onBlur={() => setTouched(true)} errorText={touched || cleanName.length >= 3 ? problem ?? undefined : undefined}
          placeholder="Por ejemplo: Torres del Sol" />
        <TextField label="Descripción (opcional)" kind="multiline" testID="board-form-description" value={description}
          maxLength={DESCRIPTION_MAX} onChangeText={setDescription}
          helperText={`Por ejemplo: Torres A y B, 40 departamentos · ${description.length}/${DESCRIPTION_MAX}`} />
        {canAssignSupervisor ? (
          <Select label="Supervisor" testID={editing ? "board-edit-supervisor" : "board-create-supervisor"}
            value={supervisorId} options={options} onChange={setSupervisorId} helperText={supervisorHelp} />
        ) : null}
      </View>
    </Dialog>
  );
}
