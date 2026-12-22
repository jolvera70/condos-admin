// components/announcements/AnnouncementFormDialog.tsx — UI-PERSONAL V-2: publicar o editar un comunicado en un
// Dialog (antes se editaba en el mismo formulario de crear, sin aviso). Mismo contrato que ya usaban las pantallas:
// POST /board/boards/{id}/announcements y PATCH /board/announcements/{id}.
import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Banner, Dialog, TextField, color, space, type } from "@/theme";
import { AttachmentField, type AttachmentValue } from "../files/AttachmentField";
import { apiAuth } from "../../lib/api";
import { OPERATOR_UPLOAD_FORBIDDEN } from "../../lib/files";

export type AnnouncementDto = {
  id: string; title?: string | null; body?: string | null; status?: string | null; createdAt?: string | null;
  attachmentFileId?: string | null; attachmentFileName?: string | null; attachmentContentType?: string | null;
};

const TITLE_MAX = 120;
const BODY_MAX = 2000;
export function announcementProblems(title: string, body: string, hasFile: boolean): { title?: string; body?: string } {
  const p: { title?: string; body?: string } = {};
  if (!title.trim()) p.title = "Escribe el título del comunicado.";
  else if (title.trim().length > TITLE_MAX) p.title = `Usa ${TITLE_MAX} caracteres o menos.`;
  if (body.length > BODY_MAX) p.body = `Usa ${BODY_MAX} caracteres o menos.`;
  else if (!body.trim() && !hasFile) p.body = "Escribe un mensaje o adjunta un archivo.";
  return p;
}

export function AnnouncementFormDialog({ visible, editing, orgId, boardId, canUseFiles, onClose, onSaved }: {
  visible: boolean; editing: AnnouncementDto | null; orgId: string; boardId: string; canUseFiles: boolean;
  onClose: () => void; onSaved: (edited: boolean) => void;
}) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [file, setFile] = useState<AttachmentValue>(null);
  const [attempted, setAttempted] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    setTitle(editing?.title ?? ""); setBody(editing?.body ?? "");
    setFile(editing?.attachmentFileId ? { fileId: editing.attachmentFileId, fileName: editing.attachmentFileName || "Archivo adjunto", contentType: editing.attachmentContentType ?? undefined } : null);
    setAttempted(false); setTouched({}); setSaving(false); setError(null);
  }, [visible, editing]);

  const problems = announcementProblems(title, body, !!file);
  const invalid = !!(problems.title || problems.body);
  const unchanged = !!editing && title === (editing.title ?? "") && body === (editing.body ?? "") && (file?.fileId ?? null) === (editing.attachmentFileId ?? null);
  const show = (k: "title" | "body") => (touched[k] || attempted ? problems[k] : undefined);

  const submit = async () => {
    setAttempted(true);
    if (invalid || unchanged || saving) return;
    setSaving(true);
    setError(null);
    const payload = {
      title: title.trim(), body: body.trim() || undefined,
      attachmentFileId: file?.fileId ?? undefined, attachmentFileName: file?.fileName ?? undefined, attachmentContentType: file?.contentType || undefined,
    };
    try {
      if (editing) await apiAuth(`/board/announcements/${encodeURIComponent(editing.id)}`, "PATCH", payload);
      else await apiAuth(`/board/boards/${encodeURIComponent(boardId)}/announcements`, "POST", payload);
      onSaved(!!editing);
    } catch (e: any) {
      console.warn("[AnnouncementFormDialog] falló guardar", e?.status ?? "");
      setError(e?.status === 403 ? "No tienes permiso para hacer este cambio."
        : e?.status === 400 ? "Revisa el título y el mensaje: el servidor no los aceptó." : "No pudimos guardar. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog visible={visible} scrollable testID="announcement-form" title={editing ? "Editar comunicado" : "Nuevo comunicado"} onClose={onClose}
      primary={{ label: editing ? "Guardar cambios" : "Publicar", onPress: submit, loading: saving, disabled: (invalid && attempted) || unchanged, testID: "announcement-form-submit" }}
      secondary={{ label: "Cancelar", onPress: onClose }}>
      <View style={{ gap: space[4] }}>
        {error ? <Banner tone="error" message={error} testID="announcement-form-error" /> : null}
        <TextField label="Título" required testID="announcement-form-title" value={title} onChangeText={setTitle} maxLength={TITLE_MAX}
          onBlur={() => setTouched((t) => ({ ...t, title: true }))} errorText={show("title")} placeholder="Ej. Corte de agua el sábado" />
        <TextField label="Mensaje" kind="multiline" testID="announcement-form-body" value={body} onChangeText={setBody} maxLength={BODY_MAX}
          onBlur={() => setTouched((t) => ({ ...t, body: true }))} errorText={show("body")} helperText={`${body.length}/${BODY_MAX}`} />
        <AttachmentField label="Archivo adjunto (opcional)" testID="announcement-attachment-pick" value={file} onChange={setFile}
          target={{ orgId, purpose: "announcement", boardId }} disabledReason={canUseFiles ? null : OPERATOR_UPLOAD_FORBIDDEN} />
        {editing ? <Text style={[type.caption, { color: color.text.muted }]}>Los condóminos verán la versión actualizada.</Text> : null}
      </View>
    </Dialog>
  );
}
