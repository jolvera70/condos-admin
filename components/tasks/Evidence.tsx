// components/tasks/Evidence.tsx — S7 (§D7.3): galería de evidencia Antes / Después / Otros, visor a pantalla
// completa y subida con validación previa. La subida reutiliza uploadTaskFile + completeAttachment (S2-04).
// S8-01 (§D8.1): menú por evidencia (mover / reemplazar / quitar o retirar con motivo) según `permissions` del servidor.
import { useBlobUrlWithAuth } from "@/components/auth-media-web";
import { ACCEPTED_TYPES, fileUrl, MAX_FILE_BYTES, type LocalFile } from "@/lib/files";
import { useApp } from "@/lib/store";
import {
  Badge, Banner, Button, color, Dialog, EmptyState, ErrorState, formatDateTime, IconButton, layout, LoadingState, Menu,
  ProgressBar, radius, space, TextField, timeAgo, type, useToast, webFocus, type MenuItem,
} from "@/theme";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Dimensions, Image, Modal, Platform, Pressable, Text, useWindowDimensions, View } from "react-native";
import {
  changeAttachmentPhase, completeAttachment, errorInfo, guessMimeFromName, openOrDownload, removeAttachment, uploadTaskFile,
  type AttachmentDto, type EvidencePhase,
} from "./api";
import { reasonValid } from "./logic";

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

export type PendingUpload = {
  tempId: string; group: Group; name: string; status: "uploading" | "error"; file: LocalFile;
  /** S8-01: subida que reemplaza a otra evidencia. */
  replace?: ReplaceTarget;
};

/** Valida tipo y tamaño antes de subir (los mismos límites del servidor). null = válido. */
export function validateEvidence(file: Pick<LocalFile, "name" | "mimeType" | "size">): string | null {
  const mime = file.mimeType || guessMimeFromName(file.name);
  if (!ACCEPTED_TYPES.includes(mime)) return "Ese tipo de archivo no se acepta. Usa JPG, PNG, WEBP o PDF.";
  if (file.size && file.size > MAX_FILE_BYTES) return "El archivo pesa más de 10 MB.";
  return null;
}

/** S8-01: reemplazo = subir la nueva y, si sube, retirar la anterior (con motivo si se requiere). */
export type ReplaceTarget = { old: AttachmentDto; reason?: string };

export function useEvidenceUpload({ orgId, boardId, taskId, onUploaded, onReplaced }: {
  orgId: string; boardId: string; taskId: string; onUploaded: (a: AttachmentDto) => void;
  /** S8-01: la anterior se retiró (true) o no se pudo retirar (false). */
  onReplaced?: (oldId: string, removed: boolean) => void;
}) {
  const toast = useToast();
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const seq = useRef(0);

  const run = useCallback(async (p: PendingUpload) => {
    setPending((xs) => xs.map((x) => (x.tempId === p.tempId ? { ...x, status: "uploading" } : x)));
    let saved: AttachmentDto;
    try {
      const stored = await uploadTaskFile(orgId, boardId, p.file);
      saved = await completeAttachment(boardId, taskId, stored.key, stored.contentType, stored.size, phaseOf(p.group));
    } catch (e) {
      console.error("No se pudo subir la evidencia", e);
      setPending((xs) => xs.map((x) => (x.tempId === p.tempId ? { ...x, status: "error" } : x)));
      return;
    }
    setPending((xs) => xs.filter((x) => x.tempId !== p.tempId));
    onUploaded({ ...saved, phase: saved.phase ?? phaseOf(p.group) });
    if (!p.replace) { toast.show("Evidencia agregada", "success"); return; }
    // Orden técnico (§D8.1): la nueva ya subió; ahora se retira la anterior.
    try {
      await removeAttachment(boardId, taskId, p.replace.old.id, p.replace.reason);
      onReplaced?.(p.replace.old.id, true);
      toast.show("Evidencia reemplazada", "success");
    } catch (e) {
      console.error("No se pudo retirar la evidencia reemplazada", e);
      onReplaced?.(p.replace.old.id, false);
      toast.show("Se agregó la nueva foto, pero no pudimos quitar la anterior.", "warning");
    }
  }, [orgId, boardId, taskId, onUploaded, onReplaced, toast]);

  const add = useCallback((group: Group, files: LocalFile[], replace?: ReplaceTarget) => {
    for (const f of files.slice(0, replace ? 1 : files.length)) {
      const problem = validateEvidence(f);
      if (problem) { toast.show(problem, "error"); continue; }
      const p: PendingUpload = { tempId: `up-${++seq.current}`, group, name: f.name, status: "uploading", file: f, replace };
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

/* ------------------------------ S8-01: acciones sobre una evidencia ------------------------------ */

/** Lo que la galería necesita para quitar/mover/reemplazar (si falta, la galería es de solo lectura). */
export type EvidenceActions = {
  boardId: string;
  taskId: string;
  taskStatus: string;
  /** Actualización optimista de la lista. */
  setItems: (fn: (xs: AttachmentDto[]) => AttachmentDto[]) => void;
  /** Recarga la evidencia del servidor (p. ej. tras un 409). */
  reload: () => void;
  /** Hubo un movimiento: recargar la bitácora. */
  onEvent: () => void;
};

type Rect = { x: number; y: number; w: number; h: number };
const MENU_WIDTH = 232;
/** Popover anclado al botón: debajo si cabe, si no arriba; siempre dentro de la ventana. */
function placeMenu(r: Rect, items: number): { top: number; left: number } {
  const win = Dimensions.get("window");
  const height = items * layout.minTouch + space[4];
  const below = r.y + r.h + 4;
  const top = below + height <= win.height - space[2] ? below : Math.max(space[2], r.y - height - 4);
  const left = Math.min(Math.max(space[2], r.x + r.w - MENU_WIDTH), win.width - MENU_WIDTH - space[2]);
  return { top, left };
}

const otherPhase = (a: AttachmentDto): EvidencePhase => (a.phase === "BEFORE" ? "AFTER" : a.phase === "AFTER" ? "BEFORE" : "BEFORE");
const phaseLabel = (p: EvidencePhase) => (p === "BEFORE" ? "Antes" : "Después");
const hasActions = (a: AttachmentDto) => !!a.permissions && (a.permissions.remove || (a.permissions.changePhase && isImage(a)));
const REASON_MAX = 300;

/** Diálogo de quitar / retirar / reemplazar (§D8.1). */
function RemoveEvidenceDialog({ att, mode, taskStatus, userName, busy, onClose, onConfirm }: {
  att: AttachmentDto; mode: "remove" | "replace"; taskStatus: string; userName: (id?: string | null) => string;
  busy: boolean; onClose: () => void; onConfirm: (reason?: string) => void;
}) {
  const withReason = !!att.permissions?.reasonRequired;
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const valid = reasonValid(reason);
  const kind = att.phase === "BEFORE" ? "Antes" : att.phase === "AFTER" ? "Después" : "Archivo";
  const title = mode === "replace" ? "Reemplazar evidencia" : withReason ? "¿Retirar esta evidencia?" : "¿Quitar esta evidencia?";
  const primaryLabel = mode === "replace" ? (isImage(att) ? "Elegir la nueva foto" : "Elegir el nuevo archivo")
    : withReason ? "Retirar evidencia" : "Quitar evidencia";
  return (
    <Dialog visible testID="evidence-remove-dialog" title={title} destructive={mode === "remove"} onClose={onClose}
      secondary={{ label: "Volver", onPress: onClose, testID: "evidence-remove-cancel" }}
      primary={{ label: primaryLabel, testID: "evidence-remove-confirm", loading: busy, disabled: withReason && !valid,
        onPress: () => onConfirm(withReason ? reason.trim() : undefined) }}>
      <View style={{ gap: space[3] }}>
        <View style={{ flexDirection: "row", gap: space[3], alignItems: "center" }}>
          {isImage(att)
            ? <AuthImage fileKey={att.key} accessibilityLabel={`Evidencia: ${kind}`} style={{ width: 96, height: 96, borderRadius: radius.md, borderWidth: 1, borderColor: color.border.subtle }} />
            : <View style={{ width: 96, height: 96, borderRadius: radius.md, borderWidth: 1, borderColor: color.border.subtle, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="document-text-outline" size={28} color={color.action.primary} />
            </View>}
          <Text style={[type.caption, { color: color.text.muted, flex: 1 }]}>{kind} · subida {timeAgo(att.createdAt)}</Text>
        </View>
        <Text style={[type.body, { color: color.text.secondary }]}>
          {withReason
            ? `${userName(att.createdBy)} la subió el ${formatDateTime(att.createdAt)}. Dejará de verse en la tarea y en el reporte para el comité. Quedará en la actividad con tu nombre y el motivo.`
            : "Dejará de verse en la tarea. Si te equivocaste de foto, puedes subir otra."}
        </Text>
        {withReason && taskStatus === "DONE" ? (
          <Banner tone="warning" message="Esta tarea ya está terminada. Si retiras la foto del antes o del después, el bloque «Antes y después» puede dejar de mostrarse." />
        ) : null}
        {withReason ? (
          <View style={{ gap: space[1] }}>
            <TextField testID="evidence-remove-reason" kind="multiline" label="Motivo" required placeholder="Ej. La foto es de otro condominio"
              value={reason} maxLength={REASON_MAX} onChangeText={(v) => { setReason(v); setTouched(true); }}
              helperText={touched && !valid ? undefined : "Se mostrará en la actividad de la tarea."}
              errorText={touched && !valid ? "Escribe un motivo de 3 a 300 caracteres." : undefined} />
            <Text style={[type.caption, { color: color.text.muted, alignSelf: "flex-end" }]}>{reason.length}/{REASON_MAX}</Text>
          </View>
        ) : null}
      </View>
    </Dialog>
  );
}

/* ------------------------------ galería ------------------------------ */

export function EvidenceGallery({ items, loading, error, onRetry, canUpload, pending, onAdd, onRetryUpload, userName, testID = "task-evidence", addRefs, actions }: {
  items: AttachmentDto[]; loading?: boolean; error?: boolean; onRetry: () => void; canUpload: boolean;
  pending: PendingUpload[]; onAdd: (g: Group, files: LocalFile[], replace?: ReplaceTarget) => void; onRetryUpload: (tempId: string) => void;
  userName: (id?: string | null) => string; testID?: string;
  /** Para abrir el selector desde fuera (p. ej. "Agregar foto del después" del diálogo de terminar). */
  addRefs?: React.MutableRefObject<Partial<Record<Group, () => void>>>;
  /** S8-01: quitar / mover / reemplazar (según `permissions` de cada evidencia). */
  actions?: EvidenceActions;
}) {
  const { width } = useWindowDimensions();
  const mobile = width < layout.breakpointMobile;
  const perRow = mobile ? 3 : 4;
  const [viewer, setViewer] = useState<{ list: AttachmentDto[]; index: number } | null>(null);
  const [menu, setMenu] = useState<{ att: AttachmentDto; at?: { top: number; left: number } } | null>(null);
  const [dialog, setDialog] = useState<{ att: AttachmentDto; mode: "remove" | "replace" } | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const inputs = useRef<Partial<Record<Group, HTMLInputElement | null>>>({});
  const replaceRef = useRef<ReplaceTarget | undefined>(undefined);

  const openPicker = useCallback(async (g: Group, replace?: ReplaceTarget) => {
    replaceRef.current = replace;
    if (Platform.OS === "web") { inputs.current[g]?.click(); return; }
    try {
      const files = await pickNative(g);
      if (files.length) onAdd(g, files, replace); // cancelar el selector no quita nada
    } catch (e) { console.error("No se pudo abrir el selector", e); toast.show("No pudimos abrir la cámara o los archivos.", "error"); }
  }, [onAdd, toast]);
  if (addRefs) addRefs.current = { before: () => openPicker("before"), after: () => openPicker("after"), other: () => openPicker("other") };

  /** Quita de la lista (y del visor abierto) una evidencia retirada. */
  const dropLocal = useCallback((id: string) => {
    actions?.setItems((xs) => xs.filter((x) => x.id !== id));
    setViewer((v) => {
      if (!v) return v;
      const list = v.list.filter((x) => x.id !== id);
      if (!list.length) return null;
      return { list, index: Math.min(v.index, list.length - 1) };
    });
  }, [actions]);

  const move = useCallback(async (a: AttachmentDto, to: EvidencePhase) => {
    if (!actions) return;
    const from = a.phase ?? null;
    actions.setItems((xs) => xs.map((x) => (x.id === a.id ? { ...x, phase: to } : x)));
    setViewer((v) => (v ? { ...v, list: v.list.map((x) => (x.id === a.id ? { ...x, phase: to } : x)) } : v));
    try {
      await changeAttachmentPhase(actions.boardId, actions.taskId, a.id, to);
      toast.show(`Movida a ${phaseLabel(to)}`, "success");
      actions.onEvent();
    } catch (e) {
      console.error("No se pudo mover la evidencia", e);
      actions.setItems((xs) => xs.map((x) => (x.id === a.id ? { ...x, phase: from } : x)));
      // S9-02 (ARQ-58 / S8-REV-08): el visor abierto también vuelve a la fase anterior
      setViewer((v) => (v ? { ...v, list: v.list.map((x) => (x.id === a.id ? { ...x, phase: from } : x)) } : v));
      toast.show("No pudimos mover la evidencia.", "error");
    }
  }, [actions, toast]);

  const confirmDialog = useCallback(async (reason?: string) => {
    if (!dialog || !actions) return;
    const { att, mode } = dialog;
    if (mode === "replace") {
      setDialog(null);
      void openPicker(groupOf(att), { old: att, reason });
      return;
    }
    setBusy(true);
    try {
      await removeAttachment(actions.boardId, actions.taskId, att.id, reason);
      dropLocal(att.id);
      setDialog(null);
      toast.show(reason ? "Evidencia retirada" : "Evidencia quitada", "success");
      actions.onEvent();
    } catch (e) {
      console.error("No se pudo quitar la evidencia", e);
      const info = errorInfo(e);
      if (info.status === 409 || info.code === "TASK_CLOSED") {
        toast.show("La tarea ya se cerró; pide a la administración que la retire.", "error");
        actions.reload();
      } else if (info.status === 400) {
        toast.show("Revisa el motivo: solo texto, de 3 a 300 caracteres.", "error");
      } else {
        toast.show("No pudimos quitar la evidencia. Inténtalo de nuevo.", "error");
      }
    } finally {
      setBusy(false);
    }
  }, [dialog, actions, openPicker, dropLocal, toast]);

  /** Reemplazo: sin motivo va directo al selector; con motivo, primero el diálogo. */
  const startReplace = useCallback((a: AttachmentDto) => {
    if (a.permissions?.reasonRequired) setDialog({ att: a, mode: "replace" });
    else void openPicker(groupOf(a), { old: a });
  }, [openPicker]);

  const menuItems = (a: AttachmentDto): MenuItem[] => {
    const out: MenuItem[] = [];
    const close = (fn: () => void) => () => { setMenu(null); fn(); };
    if (a.permissions?.changePhase && isImage(a)) {
      if (a.phase == null) {
        out.push({ label: "Mover a Antes", icon: "swap-horizontal-outline", testID: `evidence-move-${a.id}`, onPress: close(() => move(a, "BEFORE")) });
        out.push({ label: "Mover a Después", icon: "swap-horizontal-outline", testID: `evidence-move-after-${a.id}`, onPress: close(() => move(a, "AFTER")) });
      } else {
        const to = otherPhase(a);
        out.push({ label: `Mover a ${phaseLabel(to)}`, icon: "swap-horizontal-outline", testID: `evidence-move-${a.id}`, onPress: close(() => move(a, to)) });
      }
    }
    // S8-REV-01 (§D8.1): "Reemplazar" solo con la tarea abierta; cerrada solo se puede retirar.
    const taskOpen = actions?.taskStatus === "OPEN" || actions?.taskStatus === "IN_PROGRESS";
    if (a.permissions?.remove && taskOpen) {
      out.push({ label: isImage(a) ? "Reemplazar foto" : "Reemplazar archivo", icon: "repeat-outline", testID: `evidence-replace-${a.id}`, onPress: close(() => startReplace(a)) });
    }
    if (a.permissions?.remove) {
      out.push({ label: a.permissions.reasonRequired ? "Retirar evidencia" : "Quitar evidencia", icon: "trash-outline", tone: "danger",
        testID: `evidence-remove-${a.id}`, onPress: close(() => setDialog({ att: a, mode: "remove" })) });
    }
    return out;
  };

  if (loading) return <LoadingState variant="cards" rows={1} testID={`${testID}-loading`} />;
  if (error) return <ErrorState compact message="No pudimos cargar la evidencia." onRetry={onRetry} testID={`${testID}-error`} />;

  const groups: Group[] = ["before", "after", "other"];
  const replacing = new Set(pending.filter((p) => p.replace && p.status === "uploading").map((p) => p.replace!.old.id));
  return (
    <View testID={testID} style={{ gap: space[5] }}>
      {groups.map((g) => {
        const list = items.filter((a) => groupOf(a) === g);
        const pend = pending.filter((p) => p.group === g && !(p.replace && p.status === "uploading"));
        if (g === "other" && !list.length && !pend.length && !canUpload) return null;
        const images = list.filter(isImage);
        return (
          <View key={g} testID={`evidence-group-${g}`} style={{ gap: space[3] }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[2], flexWrap: "wrap" }}>
              <Text accessibilityRole="header" style={[type.h3, { color: color.text.primary }]}>{GROUP_TITLE[g]} ({list.length})</Text>
              {canUpload ? (
                <Button testID={`evidence-add-${g}`} variant="secondary" icon={GROUP_ADD[g].icon} label={GROUP_ADD[g].label}
                  onPress={() => openPicker(g)} />
              ) : null}
              {Platform.OS === "web" && (canUpload || actions) ? (
                <input ref={(el) => { inputs.current[g] = el; }} data-testid={`evidence-input-${g}`} type="file" aria-label={GROUP_ADD[g].label}
                  accept={g === "other" ? FILE_ACCEPT : PHOTO_ACCEPT} style={{ display: "none" }}
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []).map((f) => ({ uri: "", name: f.name, mimeType: f.type || guessMimeFromName(f.name), size: f.size, webFile: f }));
                    e.target.value = "";
                    const replace = replaceRef.current;
                    replaceRef.current = undefined;
                    if (files.length) onAdd(g, files, replace);
                  }} />
              ) : null}
            </View>
            {!list.length && !pend.length ? (
              g === "other" ? null : <EmptyState compact icon="image-outline" title={GROUP_EMPTY[g]} />
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3] }}>
                {list.map((a) => (
                  <Thumb key={a.id} att={a} caption={`${userName(a.createdBy)} · ${timeAgo(a.createdAt)}`} size={96} perRow={perRow}
                    uploading={replacing.has(a.id)}
                    onMenu={actions && hasActions(a) ? (r) => setMenu({ att: a, at: mobile ? undefined : placeMenu(r, menuItems(a).length) }) : undefined}
                    onPress={() => {
                      if (isImage(a)) setViewer({ list: images, index: Math.max(0, images.indexOf(a)) });
                      else openOrDownload(a).catch((e) => { console.error("No se pudo abrir el archivo", e); toast.show("No pudimos abrir el archivo.", "error"); });
                    }} />
                ))}
                {pend.map((p) => (
                  <View key={p.tempId} testID={`evidence-pending-${p.status}`} style={{ width: 132, gap: space[1] }}>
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
      <EvidenceViewer items={viewer?.list ?? []} index={viewer?.index ?? 0} visible={!!viewer} onClose={() => setViewer(null)} userName={userName}
        onMove={actions ? (a) => move(a, otherPhase(a)) : undefined}
        onRemove={actions ? (a) => setDialog({ att: a, mode: "remove" }) : undefined} />
      <Menu visible={!!menu} onClose={() => setMenu(null)} testID="evidence-menu" items={menu ? menuItems(menu.att) : []}
        anchor={mobile ? "sheet" : "top-right"} at={menu?.at} />
      {dialog && actions ? (
        <RemoveEvidenceDialog att={dialog.att} mode={dialog.mode} taskStatus={actions.taskStatus} userName={userName} busy={busy}
          onClose={() => setDialog(null)} onConfirm={confirmDialog} />
      ) : null}
    </View>
  );
}

function Thumb({ att, caption, size, onPress, onMenu, uploading }: {
  att: AttachmentDto; caption: string; size: number; perRow: number; onPress: () => void;
  onMenu?: (anchor: Rect) => void; uploading?: boolean;
}) {
  const label = isImage(att) ? `Ver foto: ${caption}` : `Abrir archivo ${shortName(att)}`;
  const anchor = useRef<View>(null);
  return (
    <View testID={`evidence-thumb-${att.id}`} style={{ width: size + 36, gap: space[1] }}>
      <Pressable testID={`evidence-item-${att.id}`} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
        style={(s: any) => [{ width: size, borderRadius: radius.md }, webFocus(!!s.focused)]}>
        {isImage(att) ? (
          <AuthImage fileKey={att.key} accessibilityLabel={caption} style={{ width: size, height: size, borderRadius: radius.md, borderWidth: 1, borderColor: color.border.subtle }} />
        ) : (
          <View style={{ width: size, height: size, borderRadius: radius.md, borderWidth: 1, borderColor: color.border.subtle, backgroundColor: color.bg.surface, alignItems: "center", justifyContent: "center", padding: space[2], gap: space[1] }}>
            <Ionicons name="document-text-outline" size={28} color={color.action.primary} />
            <Text numberOfLines={2} style={[type.caption, { color: color.text.secondary, textAlign: "center" }]}>{shortName(att)}</Text>
          </View>
        )}
      </Pressable>
      {uploading ? <ProgressBar value={60} label="Subiendo…" tone="info" maxWidth={size} /> : null}
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space[1] }}>
        <Text numberOfLines={2} style={[type.caption, { color: color.text.muted, flex: 1 }]}>{caption}</Text>
        {onMenu ? (
          <View ref={anchor} collapsable={false}>
            <IconButton testID={`evidence-menu-${att.id}`} icon="ellipsis-horizontal" bordered={false} accessibilityLabel="Opciones de la evidencia"
              onPress={() => {
                const node: any = anchor.current;
                if (node?.measureInWindow) node.measureInWindow((x: number, y: number, w: number, h: number) => onMenu({ x, y, w, h }));
                else onMenu({ x: space[3], y: 120, w: 44, h: 44 });
              }} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

function shortName(a: AttachmentDto): string {
  const ext = a.contentType?.includes("pdf") ? "PDF" : a.contentType?.includes("word") ? "Documento" : "Archivo";
  return ext;
}

/* ------------------------------ visor ------------------------------ */

export function EvidenceViewer({ items, index, visible, onClose, userName, onMove, onRemove, captionFor }: {
  items: AttachmentDto[]; index: number; visible: boolean; onClose: () => void; userName: (id?: string | null) => string;
  /** S8-01: acciones del visor (solo si la evidencia actual las permite). */
  onMove?: (a: AttachmentDto) => void; onRemove?: (a: AttachmentDto) => void;
  /** S8-03: pie propio (p. ej. el reporte, que no trae autor ni fecha de cada foto). */
  captionFor?: (a: AttachmentDto) => string;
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
  const a = items[Math.min(i, items.length - 1)];
  if (!visible || !a) return null;
  const phase = a.phase === "BEFORE" ? "Antes" : a.phase === "AFTER" ? "Después" : "Archivo";
  const caption = captionFor ? captionFor(a) : `${phase} · ${userName(a.createdBy)} · ${formatDateTime(a.createdAt)}`;
  const canMove = !!onMove && !!a.permissions?.changePhase && isImage(a);
  const canRemove = !!onRemove && !!a.permissions?.remove;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View testID="evidence-viewer" accessibilityRole={"dialog" as any} aria-modal aria-label="Evidencia"
        style={{ flex: 1, backgroundColor: color.bg.overlay, padding: space[4], gap: space[3] }}>
        <View style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: space[2] }}>
          {canMove ? <Button testID="viewer-move" variant="secondary" size="sm" icon="swap-horizontal-outline"
            label={`Mover a ${phaseLabel(otherPhase(a))}`} onPress={() => onMove!(a)} /> : null}
          {canRemove ? <Button testID="viewer-remove" variant="ghost" tone="danger" size="sm" icon="trash-outline"
            label={a.permissions?.reasonRequired ? "Retirar" : "Quitar"} onPress={() => onRemove!(a)} /> : null}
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
