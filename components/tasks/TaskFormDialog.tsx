// components/tasks/TaskFormDialog.tsx — S7 (§D7.5): crear / editar tarea en un Dialog del tema.
import { Banner, DateField, Dialog, Select, space, TextField } from "@/theme";
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import type { StaffUser, TaskDto } from "./api";
import { todayCdmx } from "./logic";

export type TaskFormValues = { title: string; description: string; assigneeId: string; dueDate: string };

export function TaskFormDialog({ visible, mode, initial, staff, onSubmit, onClose }: {
  visible: boolean; mode: "create" | "edit"; initial?: TaskDto | null; staff: StaffUser[];
  onSubmit: (v: TaskFormValues) => Promise<void>; onClose: () => void;
}) {
  const [v, setV] = useState<TaskFormValues>({ title: "", description: "", assigneeId: "", dueDate: "" });
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setV({
      title: initial?.title ?? "",
      description: initial?.description ?? "",
      assigneeId: initial?.assigneeId ?? "",
      dueDate: initial?.dueDate ?? "",
    });
    setTouched(false);
    setError(false);
  }, [visible, initial]);

  const options = [
    // En editar, "Sin asignar" no aparece si ya tiene responsable (el backend no permite quitarlo).
    ...(mode === "create" || !initial?.assigneeId ? [{ value: "", label: "Sin asignar" }] : []),
    ...staff.map((u) => ({ value: u.id, label: u.name })),
  ];
  const titleOk = v.title.trim().length > 0;

  const submit = async () => {
    setTouched(true);
    if (!titleOk) return;
    setBusy(true);
    setError(false);
    try {
      await onSubmit({ ...v, title: v.title.trim(), description: v.description.trim() });
    } catch (e) {
      console.error("No se pudo guardar la tarea", e);
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog visible={visible} testID="task-form" title={mode === "create" ? "Nueva tarea" : "Editar tarea"} onClose={onClose}
      secondary={{ label: "Cancelar", onPress: onClose, testID: "task-form-cancel" }}
      primary={{ label: mode === "create" ? "Crear tarea" : "Guardar cambios", onPress: submit, loading: busy, disabled: !titleOk, testID: "task-form-submit" }}>
      <View style={{ gap: space[4] }}>
        {error ? <Banner testID="task-form-error" tone="error" message="No pudimos guardar la tarea. Inténtalo de nuevo." /> : null}
        <TextField testID="task-form-title" label="Título" required maxLength={120} placeholder="Ej. Reparar fuga en la cisterna"
          value={v.title} onChangeText={(t) => setV((x) => ({ ...x, title: t }))} onBlur={() => setTouched(true)}
          errorText={touched && !titleOk ? "Escribe un título." : undefined} />
        <TextField testID="task-form-description" kind="multiline" label="Descripción" maxLength={2000}
          helperText="Qué hay que hacer y dónde (torre, área o domicilio)." value={v.description}
          onChangeText={(t) => setV((x) => ({ ...x, description: t }))} />
        <Select testID="task-form-assignee" label="Responsable" value={v.assigneeId} options={options}
          onChange={(id) => setV((x) => ({ ...x, assigneeId: id }))} />
        <DateField testID="task-form-due" label="Fecha límite" value={v.dueDate} helperText="Opcional."
          min={mode === "create" ? todayCdmx() : undefined} onChange={(d) => setV((x) => ({ ...x, dueDate: d }))} />
      </View>
    </Dialog>
  );
}
