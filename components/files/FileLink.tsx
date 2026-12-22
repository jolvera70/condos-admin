// components/files/FileLink.tsx — UI-PERSONAL (§3.1, P7): abre un archivo ya subido con el token (openUploadedFile).
// Con `canOpen=false` (operativo sin tareas en ese condominio, S9-07) se muestra con candado y no se intenta.
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Text, View } from "react-native";
import { Button, color, space, type, useToast } from "@/theme";
import { openUploadedFile } from "../../lib/attachments";
import { OPERATOR_UPLOAD_FORBIDDEN } from "../../lib/files";
import { useApp } from "../../lib/store";

export function FileLink({ fileId, fileName, fallbackLabel, canOpen = true, testID }: {
  fileId: string; fileName?: string | null; fallbackLabel: string; canOpen?: boolean; testID?: string;
}) {
  const toast = useToast();
  const { token } = useApp();
  const label = fileName || fallbackLabel;
  if (!canOpen) {
    return (
      <View testID={testID} accessibilityHint={OPERATOR_UPLOAD_FORBIDDEN} accessibilityLabel={`${label} (sin acceso)`}
        style={{ flexDirection: "row", alignItems: "center", gap: space[1], minHeight: 44 }}>
        <Ionicons name="lock-closed-outline" size={14} color={color.text.muted} />
        <Text numberOfLines={1} style={[type.caption, { color: color.text.muted, flexShrink: 1 }]}>{label}</Text>
      </View>
    );
  }
  const open = async () => {
    try {
      await openUploadedFile(fileId, token);
    } catch (e: any) {
      console.warn("[FileLink] no se pudo abrir", e?.status ?? "");
      toast.show("No pudimos abrir el archivo.", "error");
    }
  };
  return <Button testID={testID} label={label} icon="document-attach-outline" variant="ghost" onPress={open} accessibilityLabel={`Abrir ${label}`} />;
}
