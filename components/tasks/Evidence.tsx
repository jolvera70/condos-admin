// components/tasks/Evidence.tsx — S7 (§D7.3): galería de evidencia Antes / Después / Otros, visor a pantalla
// completa y subida con validación previa. La subida reutiliza uploadTaskFile + completeAttachment (S2-04).
import { useBlobUrlWithAuth } from "@/components/auth-media-web";
import { ACCEPTED_TYPES, fileUrl, MAX_FILE_BYTES, type LocalFile } from "@/lib/files";
import { useApp } from "@/lib/store";
import {
  Badge, Button, color, EmptyState, ErrorState, formatDateTime, IconButton, layout, LoadingState, ProgressBar,
  radius, space, timeAgo, type, useToast, webFocus,
} from "@/theme";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Image, Modal, Platform, Pressable, Text, useWindowDimensions, View } from "react-native";
import {
  completeAttachment, guessMimeFromName, openOrDownload, uploadTaskFile, type AttachmentDto, type EvidencePhase,
} from "./api";

export type Group = "before" | "after" | "other";
export const groupOf = (a: AttachmentDto): Group => (a.phase === "BEFORE" ? "before" : a.phase === "AFTER" ? "after" : "other");
const phaseOf = (g: Group): EvidencePhase | null => (g === "before" ? "BEFORE" : g === "after" ? "AFTER" : null);
export const isImage = (a: { contentType?: string }) => !!a.contentType?.startsWith("image/");
const GROUP_TITLE: Record<Group, string> = { before: "Antes", after: "Después", other: "Otros archivos" };
const GROUP_EMPTY: Record<Group, string> = { before: "Sin fotos del antes todavía.", after: "Sin fotos del después todavía.", other: "" };
const GROUP_ADD: Record<Group, { label: string; icon: "camera-outline" | "attach-outline" }> = {
  before: { label: "Agregar foto del antes", icon: "camera-outline" },
  after: { label: "Agregar foto del después", icon: "camera-outline" },
  other: { label: "Adjuntar archivo", icon: "attach-outline" },
};
const PHOTO_ACCEPT = ".png,.jpg,.jpeg,.webp";
const FILE_ACCEPT = ".png,.jpg,.jpeg,.webp,.pdf,.docx";

/* ------------------------------ miniatura autenticada ------------------------------ */

/** Imagen protegida: web con blob (fetch + token), nativo con cabecera Authorization. */
export function AuthImage({ fileKey, style, accessibilityLabel, resizeMode = "cover" }: {
  fileKey: string; style: any; accessibilityLabel: string; resizeMode?: "cover" | "contain";
}) {
  const url = fileUrl(fileKey);
  const blob = useBlobUrlWithAuth(Platform.OS === "web" ? url : undefined);
  const token = useApp((s) => s.token);
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const source: { uri: string; headers?: Record<string, string> } | undefined =
    Platform.OS === "web" ? (blob ? { uri: blob } : undefined) : { uri: url, headers };
  if (!source) return <View style={[style, { backgroundColor: color.bg.sunken }]} accessibilityLabel={accessibilityLabel} />;
  return <Image source={source} style={style} resizeMode={resizeMode} accessibilityLabel={accessibilityLabel} />;
}

/* ------------------------------ subida ------------------------------ */

export type PendingUpload = { tempId: string; group: Group; name: string; status: "uploading" | "error"; file: LocalFile };

/** Valida tipo y tamaño antes de subir (los mismos límites del servidor). null = válido. */
export function validateEvidence(file: Pick<LocalFile, "name" | "mimeType" | "size">): string | null {
  const mime = file.mimeType || guessMimeFromName(file.name);
  if (!ACCEPTED_TYPES.includes(mime)) return "Ese tipo de archivo no se acepta. Usa JPG, PNG, WEBP o PDF.";
  if (file.size && file.size > MAX_FILE_BYTES) return "El archivo pesa más de 10 MB.";
  return null;
}

export function useEvidenceUpload({ orgId, boardId, taskId, onUploaded }: {
  orgId: string; boardId: string; taskId: string; onUploaded: (a: AttachmentDto) => void;
}) {
  const toast = useToast();
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const seq = useRef(0);

  const run = useCallback(async (p: PendingUpload) => {
    setPending((xs) => xs.map((x) => (x.tempId === p.tempId ? { ...x, status: "uploading" } : x)));
    try {
      const stored = await uploadTaskFile(orgId, boardId, p.file);
      const saved = await completeAttachment(boardId, taskId, stored.key, stored.contentType, stored.size, phaseOf(p.group));
      setPending((xs) => xs.filter((x) => x.tempId !== p.tempId));
      onUploaded({ ...saved, phase: saved.phase ?? phaseOf(p.group) });
      toast.show("Evidencia agregada", "success");
    } catch (e) {
      console.error("No se pudo subir la evidencia", e);
      setPending((xs) => xs.map((x) => (x.tempId === p.tempId ? { ...x, status: "error" } : x)));
    }
  }, [orgId, boardId, taskId, onUploaded, toast]);

  const add = useCallback((group: Group, files: LocalFile[]) => {
    for (const f of files) {
      const problem = validateEvidence(f);
      if (problem) { toast.show(problem, "error"); continue; }
      const p: PendingUpload = { tempId: `up-${++seq.current}`, group, name: f.name, status: "uploading", file: f };
      setPending((xs) => [...xs, p]);
      void run(p);
    }
  }, [run, toast]);

  const retry = useCallback((tempId: string) => {
    const p = pending.find((x) => x.tempId === tempId);
    if (p) void run(p);
  }, [pending, run]);

  return { pending, add, retry };
}

/** Selector de archivos: web con <input type=file>; nativo con cámara (fotos) o selector de documentos. */
async function pickNative(group: Group): Promise<LocalFile[]> {
  if (group === "other") {
    const res = await DocumentPicker.getDocumentAsync({ type: ACCEPTED_TYPES, copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.[0]) return [];
    const f = res.assets[0];
    return [{ uri: f.uri, name: f.name ?? "archivo", mimeType: f.mimeType ?? guessMimeFromName(f.name), size: f.size ?? 0 }];
  }
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  const res = perm.status === "granted"
    ? await ImagePicker.launchCameraAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images }) // S2-04: sin video
    : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images });
  if (res.canceled || !res.assets?.[0]) return [];
  const a = res.assets[0];
  return [{ uri: a.uri, name: a.fileName ?? "foto.jpg", mimeType: a.mimeType ?? "image/jpeg", size: a.fileSize ?? 0 }];
}

/* ------------------------------ galería ------------------------------ */

export function EvidenceGallery({ items, loading, error, onRetry, canUpload, pending, onAdd, onRetryUpload, userName, testID = "task-evidence", addRefs }: {
  items: AttachmentDto[]; loading?: boolean; error?: boolean; onRetry: () => void; canUpload: boolean;
  pending: PendingUpload[]; onAdd: (g: Group, files: LocalFile[]) => void; onRetryUpload: (tempId: string) => void;
  userName: (id?: string | null) => string; testID?: string;
  /** Para abrir el selector desde fuera (p. ej. "Agregar foto del después" del diálogo de terminar). */
  addRefs?: React.MutableRefObject<Partial<Record<Group, () => void>>>;
}) {
  const { width } = useWindowDimensions();
  const perRow = width < layout.breakpointMobile ? 3 : 4;
  const [viewer, setViewer] = useState<{ list: AttachmentDto[]; index: number } | null>(null);
  const toast = useToast();
  const inputs = useRef<Partial<Record<Group, HTMLInputElement | null>>>({});

  const openPicker = useCallback(async (g: Group) => {
    if (Platform.OS === "web") { inputs.current[g]?.click(); return; }
    try { onAdd(g, await pickNative(g)); } catch (e) { console.error("No se pudo abrir el selector", e); toast.show("No pudimos abrir la cámara o los archivos.", "error"); }
  }, [onAdd, toast]);
  if (addRefs) addRefs.current = { before: () => openPicker("before"), after: () => openPicker("after"), other: () => openPicker("other") };

  if (loading) return <LoadingState variant="cards" rows={1} testID={`${testID}-loading`} />;
  if (error) return <ErrorState compact message="No pudimos cargar la evidencia." onRetry={onRetry} testID={`${testID}-error`} />;

  const groups: Group[] = ["before", "after", "other"];
  return (
    <View testID={testID} style={{ gap: space[5] }}>
      {groups.map((g) => {
        const list = items.filter((a) => groupOf(a) === g);
        const pend = pending.filter((p) => p.group === g);
        if (g === "other" && !list.length && !pend.length && !canUpload) return null;
        const images = list.filter(isImage);
        return (
          <View key={g} testID={`evidence-group-${g}`} style={{ gap: space[3] }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[2], flexWrap: "wrap" }}>
              <Text accessibilityRole="header" style={[type.h3, { color: color.text.primary }]}>{GROUP_TITLE[g]} ({list.length})</Text>
              {canUpload ? (
                <>
                  <Button testID={`evidence-add-${g}`} variant="secondary" icon={GROUP_ADD[g].icon} label={GROUP_ADD[g].label}
                    onPress={() => openPicker(g)} />
                  {Platform.OS === "web" ? (
                    <input ref={(el) => { inputs.current[g] = el; }} data-testid={`evidence-input-${g}`} type="file" aria-label={GROUP_ADD[g].label}
                      accept={g === "other" ? FILE_ACCEPT : PHOTO_ACCEPT} style={{ display: "none" }}
                      onChange={(e) => {
                        const files = Array.from(e.target.files ?? []).map((f) => ({ uri: "", name: f.name, mimeType: f.type || guessMimeFromName(f.name), size: f.size, webFile: f }));
                        e.target.value = "";
                        onAdd(g, files);
                      }} />
                  ) : null}
                </>
              ) : null}
            </View>
            {!list.length && !pend.length ? (
              g === "other" ? null : <EmptyState compact icon="image-outline" title={GROUP_EMPTY[g]} />
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3] }}>
                {list.map((a) => (
                  <Thumb key={a.id} att={a} caption={`${userName(a.createdBy)} · ${timeAgo(a.createdAt)}`} size={96} perRow={perRow}
                    onPress={() => {
                      if (isImage(a)) setViewer({ list: images, index: Math.max(0, images.indexOf(a)) });
                      else openOrDownload(a).catch((e) => { console.error("No se pudo abrir el archivo", e); toast.show("No pudimos abrir el archivo.", "error"); });
                    }} />
                ))}
                {pend.map((p) => (
                  <View key={p.tempId} testID={`evidence-pending-${p.status}`} style={{ width: 120, gap: space[1] }}>
                    <View style={{ width: 96, height: 96, borderRadius: radius.md, borderWidth: p.status === "error" ? 2 : 1,
                      borderColor: p.status === "error" ? color.feedback.error.solid : color.border.subtle, backgroundColor: color.bg.sunken,
                      alignItems: "center", justifyContent: "center", padding: space[2] }}>
                      <Ionicons name={p.status === "error" ? "alert-circle" : "cloud-upload-outline"} size={24}
                        color={p.status === "error" ? color.feedback.error.fg : color.text.muted} />
                    </View>
                    {p.status === "uploading"
                      ? <ProgressBar value={60} label="Subiendo…" tone="info" maxWidth={96} />
                      : (
                        <>
                          <Text style={[type.caption, { color: color.feedback.error.fg }]}>No se pudo subir</Text>
                          <Button variant="ghost" label="Reintentar" onPress={() => onRetryUpload(p.tempId)} />
                        </>
                      )}
                  </View>
                ))}
              </View>
            )}
          </View>
        );
      })}
      <EvidenceViewer items={viewer?.list ?? []} index={viewer?.index ?? 0} visible={!!viewer} onClose={() => setViewer(null)} userName={userName} />
    </View>
  );
}

function Thumb({ att, caption, size, onPress }: { att: AttachmentDto; caption: string; size: number; perRow: number; onPress: () => void }) {
  const label = isImage(att) ? `Ver foto: ${caption}` : `Abrir archivo ${shortName(att)}`;
  return (
    <Pressable testID={`evidence-item-${att.id}`} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={(s: any) => [{ width: size + 24, gap: space[1], borderRadius: radius.md }, webFocus(!!s.focused)]}>
      {isImage(att) ? (
        <AuthImage fileKey={att.key} accessibilityLabel={caption} style={{ width: size, height: size, borderRadius: radius.md, borderWidth: 1, borderColor: color.border.subtle }} />
      ) : (
        <View style={{ width: size, height: size, borderRadius: radius.md, borderWidth: 1, borderColor: color.border.subtle, backgroundColor: color.bg.surface, alignItems: "center", justifyContent: "center", padding: space[2], gap: space[1] }}>
          <Ionicons name="document-text-outline" size={28} color={color.action.primary} />
          <Text numberOfLines={2} style={[type.caption, { color: color.text.secondary, textAlign: "center" }]}>{shortName(att)}</Text>
        </View>
      )}
      <Text numberOfLines={2} style={[type.caption, { color: color.text.muted }]}>{caption}</Text>
    </Pressable>
  );
}

function shortName(a: AttachmentDto): string {
  const ext = a.contentType?.includes("pdf") ? "PDF" : a.contentType?.includes("word") ? "Documento" : "Archivo";
  return ext;
}

/* ------------------------------ visor ------------------------------ */

export function EvidenceViewer({ items, index, visible, onClose, userName }: {
  items: AttachmentDto[]; index: number; visible: boolean; onClose: () => void; userName: (id?: string | null) => string;
}) {
  const [i, setI] = useState(index);
  useEffect(() => { setI(index); }, [index, visible]);
  useEffect(() => {
    if (Platform.OS !== "web" || !visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI((x) => Math.min(items.length - 1, x + 1));
      if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, items.length, onClose]);
  const a = items[i];
  if (!visible || !a) return null;
  const phase = a.phase === "BEFORE" ? "Antes" : a.phase === "AFTER" ? "Después" : "Archivo";
  const caption = `${phase} · ${userName(a.createdBy)} · ${formatDateTime(a.createdAt)}`;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View testID="evidence-viewer" accessibilityRole={"dialog" as any} aria-modal aria-label="Evidencia"
        style={{ flex: 1, backgroundColor: color.bg.overlay, padding: space[4], gap: space[3] }}>
        <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
          <IconButton icon="close" accessibilityLabel="Cerrar" onPress={onClose} testID="evidence-viewer-close" />
        </View>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: space[2] }}>
          <IconButton icon="chevron-back" accessibilityLabel="Anterior" onPress={() => setI((x) => Math.max(0, x - 1))} />
          <View style={{ flex: 1, height: "100%" }}>
            <AuthImage fileKey={a.key} accessibilityLabel={caption} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
          </View>
          <IconButton icon="chevron-forward" accessibilityLabel="Siguiente" onPress={() => setI((x) => Math.min(items.length - 1, x + 1))} />
        </View>
        <View style={{ alignSelf: "center", backgroundColor: color.bg.surface, borderRadius: radius.md, paddingHorizontal: space[4], paddingVertical: space[2] }}>
          <Text testID="evidence-viewer-caption" style={[type.body, { color: color.text.primary }]}>{caption}</Text>
        </View>
      </View>
    </Modal>
  );
}

/** Bloque "Antes y después" (§D7.6): solo DONE y con al menos una foto en cada fase. */
export function BeforeAfter({ items }: { items: AttachmentDto[] }) {
  const { width } = useWindowDimensions();
  const before = items.find((a) => a.phase === "BEFORE" && isImage(a));
  const after = items.find((a) => a.phase === "AFTER" && isImage(a));
  if (!before || !after) return null;
  const stacked = width < layout.breakpointMobile;
  const Panel = ({ a, label, tone }: { a: AttachmentDto; label: string; tone: "neutral" | "success" }) => (
    <View style={{ flex: 1, gap: space[2] }}>
      <Badge label={label} tone={tone} />
      <View style={{ width: "100%", aspectRatio: 16 / 10, borderRadius: radius.md, overflow: "hidden", backgroundColor: color.bg.sunken }}>
        <AuthImage fileKey={a.key} accessibilityLabel={`Foto del ${label.toLowerCase()}`} style={{ width: "100%", height: "100%" }} />
      </View>
    </View>
  );
  return (
    <View testID="task-before-after" style={{ flexDirection: stacked ? "column" : "row", gap: space[4] }}>
      <Panel a={before} label="Antes" tone="neutral" />
      <Panel a={after} label="Después" tone="success" />
    </View>
  );
}
