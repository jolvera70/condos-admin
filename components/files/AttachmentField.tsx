// components/files/AttachmentField.tsx — UI-PERSONAL (ui-op-cond.md §3.1, P7): adjuntar UN archivo a un registro
// (comprobante, aviso). Reutiliza la subida que ya funcionaba (pickAndUploadFile → POST /files); la key la emite el
// servidor. Errores con texto propio; 403 → Toast de S9-07 (el operativo solo sube donde tiene tareas).
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Text, View } from "react-native";
import { Button, IconButton, ProgressBar, color, radius, space, type, useToast } from "@/theme";
import { pickAndUploadFile, type UploadTarget } from "../../lib/attachments";
import { OPERATOR_UPLOAD_FORBIDDEN, isUploadForbidden } from "../../lib/files";
import { useApp } from "../../lib/store";

export type AttachmentValue = { fileId: string; fileName: string; contentType?: string } | null;

/** Tipos que se ofrecen en el selector (el servidor valida por contenido). */
export const RECEIPT_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"];

export function uploadErrorText(e: unknown): string {
  const status = (e as { status?: number } | null)?.status;
  if (status === 400 || status === 415) return "Ese tipo de archivo no se acepta. Usa JPG, PNG, WEBP o PDF.";
  if (status === 413) return "El archivo pesa más de 10 MB.";
  return "No pudimos subir el archivo. Inténtalo de nuevo.";
}

export function AttachmentField({ label, value, onChange, target, accept = RECEIPT_TYPES, disabledReason, helperText, testID }: {
  label: string; value: AttachmentValue; onChange: (v: AttachmentValue) => void; target: UploadTarget;
  accept?: string[]; disabledReason?: string | null; helperText?: string; testID: string;
}) {
  const toast = useToast();
  const { token } = useApp();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async () => {
    if (uploading || disabledReason) return;
    setError(null);
    setUploading(true);
    try {
      const up = await pickAndUploadFile(target, token, accept);
      if (up) onChange({ fileId: up.fileId, fileName: up.fileName, contentType: up.contentType });
    } catch (e) {
      console.warn("[AttachmentField] falló la subida", (e as any)?.status ?? "");
      if (isUploadForbidden(e)) toast.show(OPERATOR_UPLOAD_FORBIDDEN, "error");
      else setError(uploadErrorText(e));
    } finally {
      setUploading(false);
    }
  };

  return (
    <View style={{ gap: space[1] + 2 }}>
      <Text style={[type.label, { color: color.text.primary }]}>{label}</Text>
      {value ? (
        <View testID={`${testID}-file`} style={{ flexDirection: "row", alignItems: "center", gap: space[2], borderWidth: 1, borderColor: color.border.subtle, borderRadius: radius.md, paddingLeft: space[3] }}>
          <Ionicons name="document-attach-outline" size={18} color={color.text.secondary} />
          <Text numberOfLines={1} style={[type.body, { color: color.text.primary, flex: 1 }]}>{value.fileName}</Text>
          <IconButton icon="close" bordered={false} accessibilityLabel="Quitar archivo" testID={`${testID}-remove`} onPress={() => onChange(null)} />
        </View>
      ) : uploading ? (
        <View style={{ gap: space[2], minHeight: 44, justifyContent: "center" }}>
          <ProgressBar value={60} label="Subiendo archivo" tone="info" maxWidth={320} />
          <Text style={[type.caption, { color: color.text.muted }]}>Subiendo archivo…</Text>
        </View>
      ) : (
        <Button testID={testID} label="Adjuntar archivo" icon="attach-outline" variant="secondary" onPress={pick} disabled={!!disabledReason} />
      )}
      {error ? (
        <View style={{ flexDirection: "row", gap: space[1], alignItems: "center" }} accessibilityLiveRegion="polite">
          <Ionicons name="alert-circle" size={14} color={color.feedback.error.fg} />
          <Text testID={`${testID}-error`} style={[type.caption, { color: color.feedback.error.fg, flexShrink: 1 }]}>{error}</Text>
        </View>
      ) : (
        <Text style={[type.caption, { color: color.text.muted }]}>{disabledReason || helperText || "JPG, PNG, WEBP o PDF de hasta 10 MB."}</Text>
      )}
    </View>
  );
}
