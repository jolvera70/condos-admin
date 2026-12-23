// components/people/AccessBadge.tsx
// S12-03 (Diseño §2.1): estado de una persona con su invitación. ACTIVE → "Activo"/"Suspendido"/"Desactivado" de
// siempre; invitación vigente → "Invitación pendiente" (info, sobre) + "Enviada el …"; vencida → "Invitación vencida"
// (warning, reloj) + "Venció el …". Ícono + texto, nunca solo color. S12-06 (S12-REV-07): badge en una sola línea.
import React from "react";
import { Text, View } from "react-native";
import { Badge, color, formatDate, type, type FeedbackTone } from "@/theme";
import { displayStatus, type PersonVm, type UserStatus } from "../../lib/people";

const STATUS_BADGE: Record<UserStatus, { tone: FeedbackTone; icon: string }> = {
  ACTIVE: { tone: "success", icon: "checkmark-circle-outline" },
  SUSPENDED: { tone: "warning", icon: "pause-circle-outline" },
  ARCHIVED: { tone: "neutral", icon: "close-circle-outline" },
};

export function AccessBadge({ person, withDate = true, testID }: {
  person: Pick<PersonVm, "status" | "access" | "invitedAt" | "inviteExpiresAt">; withDate?: boolean; testID?: string;
}) {
  const d = displayStatus(person);
  const badge = d.kind === "invited" ? <Badge size="sm" tone="info" icon="mail-outline" label={d.label} testID={testID} nowrap />
    : d.kind === "expired" ? <Badge size="sm" tone="warning" icon="time-outline" label={d.label} testID={testID} nowrap />
    : <Badge size="sm" label={d.label} tone={STATUS_BADGE[person.status].tone} icon={STATUS_BADGE[person.status].icon} testID={testID} />;
  if (!withDate || d.kind === "status" || !d.date) return badge;
  return (
    <View style={{ gap: 2 }}>
      {badge}
      <Text style={[type.caption, { color: color.text.muted }]}>
        {d.kind === "invited" ? `Enviada el ${formatDate(d.date)}` : `Venció el ${formatDate(d.date)}`}
      </Text>
    </View>
  );
}
