// components/tasks/TaskBits.tsx — S7 (§D7.2, §D7.3): DueBadge y TaskCard, compartidos por el administrador y el operativo.
import { Ionicons } from "@expo/vector-icons";
import { Badge, color, formatDate, layout, radius, relativeDue, space, TaskStatusBadge, taskStatusLabel, type } from "@/theme";
import React from "react";
import { Pressable, Text, View } from "react-native";
import type { TaskDto } from "./api";
import { dueDays } from "./logic";

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function Muted({ icon, text, tone }: { icon: keyof typeof Ionicons.glyphMap; text: string; tone?: "warning" }) {
  const fg = tone === "warning" ? color.feedback.warning.fg : color.text.muted;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Ionicons name={icon} size={14} color={fg} accessibilityElementsHidden importantForAccessibility="no" />
      <Text style={[type.caption, { color: fg }]}>{text}</Text>
    </View>
  );
}

/** Texto de vencimiento para lectores de pantalla y para la tarjeta. */
export function dueText(t: Pick<TaskDto, "status" | "dueDate">, now: Date = new Date()): string {
  if (!t.dueDate) return "Sin fecha límite";
  const d = dueDays(t, now);
  if (d === null) return `Fecha límite ${formatDate(t.dueDate)}`;
  if (d < 0) return `Vencida · ${relativeDue(t.dueDate, now)}`;
  if (d === 0) return "Vence hoy";
  if (d <= 3) return cap(relativeDue(t.dueDate, now));
  return `Vence el ${formatDate(t.dueDate)}`;
}

/** §D7.2: vencida (error), hoy (warning), 1–3 días y > 3 días (texto); terminada/cancelada sin badge. */
export function DueBadge({ dueDate, status, now, testID = "task-due" }: { dueDate?: string | null; status: string; now?: Date; testID?: string }) {
  const t = { dueDate, status };
  if (!dueDate) return <View testID={testID}><Muted icon="calendar-outline" text="Sin fecha límite" /></View>;
  const d = dueDays(t, now);
  if (d === null) return <View testID={testID}><Muted icon="calendar-outline" text={formatDate(dueDate)} /></View>;
  if (d < 0) return <Badge testID={testID} tone="error" icon="alert-circle" size="sm" label={dueText(t, now)} />;
  if (d === 0) return <Badge testID={testID} tone="warning" icon="alarm-outline" size="sm" label="Vence hoy" />;
  return <View testID={testID}><Muted icon="calendar-outline" text={dueText(t, now)} /></View>;
}

/** Nombre del responsable o "Sin asignar" (warning). */
export function AssigneeText({ name }: { name?: string | null }) {
  return name ? <Muted icon="person-outline" text={name} /> : <Muted icon="person-outline" text="Sin asignar" tone="warning" />;
}

export function TaskCard({ task, assigneeName, boardName, showBoard, onPress, testID = "task-card" }: {
  task: TaskDto; assigneeName?: string | null; boardName?: string; showBoard?: boolean; onPress: () => void; testID?: string;
}) {
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button"
      accessibilityLabel={`${task.title}, ${taskStatusLabel(task.status)}, ${dueText(task)}, ${assigneeName || "Sin asignar"}`}
      style={(s: any) => [{
        minHeight: 72, backgroundColor: s.hovered ? color.bg.sunken : color.bg.surface, borderWidth: 1,
        borderColor: color.border.subtle, borderRadius: radius.lg, padding: space[4], gap: space[2],
      }, s.focused ? { borderColor: color.border.focus, borderWidth: 2 } : null]}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space[3] }}>
        <Text numberOfLines={2} style={[type.h3, { color: color.text.primary, flex: 1 }]}>{task.title}</Text>
        <TaskStatusBadge status={task.status} size="sm" />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space[3], rowGap: space[1], minHeight: layout.minTouch - space[6] }}>
        <DueBadge dueDate={task.dueDate} status={String(task.status)} />
        <AssigneeText name={assigneeName} />
        {showBoard ? <Muted icon="business-outline" text={boardName || "Condominio"} /> : null}
      </View>
    </Pressable>
  );
}
