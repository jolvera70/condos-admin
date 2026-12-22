// components/announcements/AnnouncementCard.tsx — UI-PERSONAL V-2: un comunicado con su fecha, cuerpo recortado con
// "Ver más" y el adjunto (FileLink, con candado si el operativo no tiene tareas en el condominio).
import React, { useState } from "react";
import { Text, View } from "react-native";
import { Badge, Button, Card, StatusBadge, announcementStatus, color, daysUntil, formatDate, space, type } from "@/theme";
import { FileLink } from "../files/FileLink";
import type { AnnouncementDto } from "./AnnouncementFormDialog";

export function AnnouncementCard({ a, lines, canOpenFiles, showNew, action }: {
  a: AnnouncementDto; lines: number; canOpenFiles: boolean; showNew?: boolean; action?: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const body = a.body ?? "";
  const long = body.split("\n").length > lines || body.length > lines * 90;
  const age = a.createdAt ? -(daysUntil(a.createdAt) ?? -99) : 99;
  return (
    <Card testID={`announcement-${a.id}`}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: space[3], flexWrap: "wrap" }}>
        <View style={{ flex: 1, minWidth: 200, gap: space[1] }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], flexWrap: "wrap" }}>
            <Text accessibilityRole="header" style={[type.h3, { color: color.text.primary, flexShrink: 1 }]}>{a.title || "Sin título"}</Text>
            {showNew && age <= 7 ? <Badge size="sm" tone="info" label="Nuevo" /> : null}
            <StatusBadge status={a.status ?? "ACTIVE"} map={announcementStatus} size="sm" />
          </View>
          <Text style={[type.caption, { color: color.text.muted }]}>{a.createdAt ? `Publicado el ${formatDate(a.createdAt)}` : "Publicado"}</Text>
        </View>
        {action}
      </View>
      {body ? (
        <View style={{ gap: space[1] }}>
          <Text testID={`announcement-body-${a.id}`} numberOfLines={expanded ? undefined : lines} style={[type.body, { color: color.text.secondary }]}>{body}</Text>
          {long ? (
            <Button testID={`announcement-more-${a.id}`} label={expanded ? "Ver menos" : "Ver más"} variant="ghost"
              accessibilityLabel={expanded ? "Ver menos" : "Ver más"} onPress={() => setExpanded((x) => !x)} />
          ) : null}
        </View>
      ) : null}
      {a.attachmentFileId ? (
        <FileLink testID={`announcement-file-${a.id}`} fileId={a.attachmentFileId} fileName={a.attachmentFileName} fallbackLabel="Archivo adjunto" canOpen={canOpenFiles} />
      ) : null}
    </Card>
  );
}
