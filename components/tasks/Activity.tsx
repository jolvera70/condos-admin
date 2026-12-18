// components/tasks/Activity.tsx — S7 (§D7.3): CommentBox y TaskTimeline. Solo eventos reales: creación,
// evidencia (agrupada por autor + fase en ventanas de 10 min), comentarios y término (completedAt, BE-4).
import { Button, color, formatDateTime, parseDateOnly, space, TextField, timeAgo, type, useToast } from "@/theme";
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Text, View } from "react-native";
import type { AttachmentDto, CommentDto, TaskDto, TaskEventDto } from "./api";
import { commentDate, movementText, phaseNoun } from "./logic";

const MAX = 1000;

export function CommentBox({ onSubmit, testID = "task-comment" }: { onSubmit: (text: string) => Promise<void>; testID?: string }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const send = async () => {
    const t = text.trim();
    if (!t) return;
    setBusy(true);
    try {
      await onSubmit(t);
      setText("");
      toast.show("Comentario agregado", "success");
    } catch (e) {
      console.error("No se pudo publicar el comentario", e);
      toast.show("No pudimos publicar el comentario.", "error"); // conserva el texto
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: space[2] }}>
      <TextField testID={testID} kind="multiline" label="Agregar comentario" placeholder="Escribe una nota para el equipo…"
        value={text} maxLength={MAX} onChangeText={setText} />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[2] }}>
        <Text style={[type.caption, { color: color.text.muted }]}>{text.length}/{MAX}</Text>
        <Button testID="task-comment-submit" label="Comentar" onPress={send} loading={busy} disabled={!text.trim()} />
      </View>
    </View>
  );
}

type Event = {
  key: string; at: number; tone: "info" | "success" | "neutral" | "warning"; title: React.ReactNode; body?: string; when: string;
  testID?: string;
};


const ms = (v?: string | null) => parseDateOnly(v)?.getTime() ?? 0;

export function buildTimeline(task: TaskDto, comments: CommentDto[], evidence: AttachmentDto[], userName: (id?: string | null) => string,
  events: TaskEventDto[] = []): Event[] {
  const out: Event[] = [];
  // S8-01 (BE-8.4): retiros y cambios de fase de la bitácora del servidor (nombre resuelto por el servidor).
  for (const e of events) {
    const m = movementText(e);
    if (!m) continue;
    out.push({ key: `e-${e.id}`, at: ms(e.at), tone: m.tone, testID: m.kind === "removed" ? "timeline-evidence-removed" : "timeline-evidence-moved",
      when: m.kind === "removed" ? `${phaseNoun(e.phase)} · ${timeAgo(e.at)}` : timeAgo(e.at), title: m.title, body: m.body });
  }
  if (task.createdAt) {
    out.push({ key: "created", at: ms(task.createdAt), tone: "neutral", when: formatDateTime(task.createdAt),
      title: `Creada por ${task.reportedBy ? userName(task.reportedBy) : "la administración"}` });
  }
  // Evidencia agrupada por autor + fase en ventanas de 10 minutos.
  const sorted = [...evidence].sort((a, b) => ms(a.createdAt) - ms(b.createdAt));
  let cur: { by?: string | null; phase?: string | null; first: number; last: number; n: number; at: string } | null = null;
  const flush = () => {
    if (!cur) return;
    const what = cur.phase === "BEFORE" ? `foto${cur.n === 1 ? "" : "s"} del antes` : cur.phase === "AFTER" ? `foto${cur.n === 1 ? "" : "s"} del después` : `archivo${cur.n === 1 ? "" : "s"}`;
    out.push({ key: `ev-${cur.first}-${cur.by}-${cur.phase}`, at: cur.last, tone: "info", when: timeAgo(cur.at),
      title: `${userName(cur.by)} agregó ${cur.n} ${what}` });
  };
  for (const a of sorted) {
    const t = ms(a.createdAt);
    if (cur && cur.by === a.createdBy && cur.phase === (a.phase ?? null) && t - cur.first <= 10 * 60_000) {
      cur.n++; cur.last = t; cur.at = a.createdAt ?? cur.at;
    } else {
      flush();
      cur = { by: a.createdBy, phase: a.phase ?? null, first: t, last: t, n: 1, at: a.createdAt ?? "" };
    }
  }
  flush();
  for (const c of comments) {
    const at = commentDate(c.createdAt);
    out.push({ key: `c-${c.id}`, at: ms(at), tone: "neutral", when: timeAgo(at), title: userName(c.authorId), body: c.text });
  }
  if (task.status === "DONE" && task.completedAt) {
    out.push({ key: "done", at: ms(task.completedAt), tone: "success", when: formatDateTime(task.completedAt), title: "Terminada" });
  }
  return out.sort((a, b) => b.at - a.at);
}

export function TaskTimeline({ task, comments, evidence, userName, testID = "task-timeline", movements = [], movementsError }: {
  task: TaskDto; comments: CommentDto[]; evidence: AttachmentDto[]; userName: (id?: string | null) => string; testID?: string;
  /** S8-01: bitácora de evidencia (GET …/events). */
  movements?: TaskEventDto[];
  /** Si /events falló: el resto se ve y se avisa en una línea (sin tumbar la tarjeta). */
  movementsError?: boolean;
}) {
  const events = buildTimeline(task, comments, evidence, userName, movements);
  const warn = movementsError
    ? <Text testID="timeline-events-error" style={[type.caption, { color: color.text.muted }]}>No pudimos cargar todos los movimientos.</Text>
    : null;
  if (!events.length) return <View style={{ gap: space[2] }}><Text style={[type.body, { color: color.text.muted }]}>Sin actividad todavía.</Text>{warn}</View>;
  return (
    <View style={{ gap: space[2] }}>
    {warn}
    <View testID={testID} style={{ borderLeftWidth: 2, borderLeftColor: color.border.subtle, marginLeft: space[1], gap: space[4], paddingVertical: space[1] }}>
      {events.map((e) => (
        <View key={e.key} testID={e.testID} style={{ flexDirection: "row", gap: space[3] }}>
          <View style={{ width: 12, height: 12, borderRadius: 6, marginLeft: -7, marginTop: 5, backgroundColor: color.feedback[e.tone].solid }} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[type.bodyStrong, { color: color.text.primary }]}>{e.title}</Text>
            {e.body ? <Text style={[type.body, { color: color.text.primary }]}>{e.body}</Text> : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Ionicons name="time-outline" size={12} color={color.text.muted} />
              <Text style={[type.caption, { color: color.text.muted }]}>{e.when}</Text>
            </View>
          </View>
        </View>
      ))}
    </View>
    </View>
  );
}
