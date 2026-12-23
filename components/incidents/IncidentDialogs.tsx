// components/incidents/IncidentDialogs.tsx — UI-CONDOMINO CO-1 (ui-op-cond.md): Dialogs de "Incidencias" del condómino.
// - IncidentFormDialog: reportar (con hasta 3 fotos) o editar (título y detalles). Si alguna foto no sube, el reporte
//   YA existe: el Dialog se queda abierto con las fotos fallidas, "Reintentar" por foto y "Terminar".
// - IncidentDetailDialog: descripción completa, estado y fotos del reporte (el reportante puede leerlas).
// Mismo contrato que ya usaba la pantalla: POST /board/boards/{id}/tasks, PUT /board/tasks/{id} y la subida de
// evidencia de lib/taskAttachments (pickEvidence / uploadEvidence) sin cambios.
import React, { useEffect, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import {
  Banner, Button, Dialog, ErrorState, IconButton, Skeleton, StatusBadge, TextField, color, formatDateTime, incidentStatus,
  radius, space, type, webFocus,
} from "@/theme";
import { AuthImage, EvidenceViewer, isImage, validateEvidence } from "../tasks/Evidence";
import { listAttachments, type AttachmentDto } from "../tasks/api";
import {
  INCIDENT_DETAILS_MAX, INCIDENT_TITLE_MAX, MAX_INCIDENT_PHOTOS, type IncidentDto, incidentDetailsProblem, incidentSaveError,
  incidentTitleProblem,
} from "../../lib/incidents";
import { apiAuth } from "../../lib/api";
import type { MyUnit } from "../../lib/condomino";
import { useApp } from "../../lib/store";
import { PickedEvidence, pickEvidence, uploadEvidence } from "../../lib/taskAttachments";
import { useSource } from "../../lib/useSource";

type Photo = { tempId: string; file: PickedEvidence; state: "ready" | "uploading" | "error" | "done" };
let seq = 0;

/* ------------------------------ reportar / editar ------------------------------ */

export function IncidentFormDialog({ visible, unit, editing, onClose, onSaved }: {
  visible: boolean; unit: MyUnit; editing: IncidentDto | null; onClose: () => void;
  /** Guardado. Con `photosPending` el reporte ya existe pero faltan fotos: el Dialog sigue abierto (fase "Terminar"). */
  onSaved: (r: { edited: boolean; photosPending: boolean }) => void;
}) {
  const token = useApp((s) => s.token);
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [touched, setTouched] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  /** Reporte ya creado con fotos pendientes (fase "Terminar"). */
  const [createdId, setCreatedId] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setTitle(editing?.title ?? ""); setDetails(editing?.description ?? ""); setPhotos([]);
    setTouched(false); setAttempted(false); setSaving(false); setPicking(false); setError(null); setPhotoError(null); setCreatedId(null);
  }, [visible, editing]);

  const titleProblem = incidentTitleProblem(title);
  const detailsProblem = incidentDetailsProblem(details);
  const invalid = !!(titleProblem || detailsProblem);
  const unchanged = !!editing && title.trim() === (editing.title ?? "").trim() && details.trim() === (editing.description ?? "").trim();
  const failed = photos.filter((p) => p.state === "error");

  const addPhoto = async () => {
    if (photos.length >= MAX_INCIDENT_PHOTOS || picking) return;
    setPicking(true);
    setPhotoError(null);
    try {
      const picked = await pickEvidence();
      if (!picked) return;
      const problem = validateEvidence({ name: picked.name, mimeType: picked.mimeType, size: picked.size });
      if (problem) { setPhotoError(problem); return; }
      setPhotos((p) => [...p, { tempId: `ph${++seq}`, file: picked, state: "ready" }]);
    } catch (e: any) {
      console.warn("[IncidentFormDialog] falló elegir la foto", e?.message ?? "");
      setPhotoError("No pudimos abrir la foto. Inténtalo de nuevo.");
    } finally {
      setPicking(false);
    }
  };

  /** Sube las fotos indicadas al reporte; devuelve cuántas fallaron. */
  const uploadAll = async (taskId: string, list: Photo[]) => {
    let fails = 0;
    for (const p of list) {
      setPhotos((all) => all.map((x) => (x.tempId === p.tempId ? { ...x, state: "uploading" } : x)));
      try {
        await uploadEvidence(unit.orgId, unit.boardId, taskId, p.file, token);
        setPhotos((all) => all.map((x) => (x.tempId === p.tempId ? { ...x, state: "done" } : x)));
      } catch (e: any) {
        fails++;
        console.warn("[IncidentFormDialog] falló subir una foto", e?.status ?? "");
        setPhotos((all) => all.map((x) => (x.tempId === p.tempId ? { ...x, state: "error" } : x)));
      }
    }
    return fails;
  };

  const submit = async () => {
    setAttempted(true);
    if (invalid || saving || (editing && unchanged)) return;
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await apiAuth(`/board/tasks/${encodeURIComponent(editing.id)}`, "PUT", { title: title.trim(), description: details.trim() });
        onSaved({ edited: true, photosPending: false });
        return;
      }
      const created: any = await apiAuth(`/board/boards/${encodeURIComponent(unit.boardId)}/tasks`, "POST", {
        // S11-03 (ARQ-70): la unidad elegida en el shell; el servidor valida que sea de la persona y de ese condominio
        title: title.trim(), description: details.trim() || undefined, unitId: unit.id,
      });
      const taskId = String(created?.id ?? "");
      const fails = taskId && photos.length ? await uploadAll(taskId, photos) : 0;
      if (fails > 0) {
        setCreatedId(taskId);
        onSaved({ edited: false, photosPending: true });
      } else {
        onSaved({ edited: false, photosPending: false });
      }
    } catch (e: any) {
      console.warn("[IncidentFormDialog] falló guardar", e?.status ?? "");
      setError(incidentSaveError(e?.status));
    } finally {
      setSaving(false);
    }
  };

  const retry = async (p: Photo) => { if (createdId) await uploadAll(createdId, [p]); };
  const uploading = photos.some((p) => p.state === "uploading");

  if (createdId) {
    // Fase 2: el reporte existe; solo quedan fotos por subir.
    return (
      <Dialog visible={visible} testID="co-incident-form" title="Reporte enviado" onClose={onClose}
        primary={{ label: "Terminar", onPress: onClose, disabled: uploading, testID: "co-incident-form-finish" }}>
        <View style={{ gap: space[3] }}>
          {failed.length ? (
            <Banner tone="warning" testID="co-incident-photos-failed"
              message={`Tu reporte ya se envió, pero ${failed.length === 1 ? "una foto no se pudo subir" : `${failed.length} fotos no se pudieron subir`}. Puedes reintentar o terminar sin ${failed.length === 1 ? "ella" : "ellas"}.`} />
          ) : uploading || !photos.every((p) => p.state === "done") ? (
            // S10-05 (S10-REV-07): no decir "listo" mientras una foto sigue subiendo (también en un reintento)
            <Banner tone="info" testID="co-incident-photos-uploading" message="Subiendo fotos…" />
          ) : (
            <Banner tone="success" testID="co-incident-photos-done" message="Listo: tu reporte ya tiene todas sus fotos." />
          )}
          {photos.filter((p) => p.state !== "done").map((p) => (
            <View key={p.tempId} testID={`co-incident-photo-failed-${p.tempId}`} style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
              <PhotoThumb file={p.file} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={[type.body, { color: color.text.primary }]}>{p.file.name}</Text>
                <Text style={[type.caption, { color: p.state === "error" ? color.feedback.error.fg : color.text.muted }]}>
                  {p.state === "uploading" ? "Subiendo…" : "No se pudo subir"}
                </Text>
              </View>
              <Button label="Reintentar" variant="secondary" icon="refresh" loading={p.state === "uploading"}
                accessibilityLabel={`Reintentar subir ${p.file.name}`} testID={`co-incident-photo-retry-${p.tempId}`} onPress={() => retry(p)} />
            </View>
          ))}
        </View>
      </Dialog>
    );
  }

  return (
    <Dialog visible={visible} scrollable testID="co-incident-form" title={editing ? "Editar incidencia" : "Reportar incidencia"} onClose={onClose}
      primary={{ label: editing ? "Guardar cambios" : "Enviar reporte", onPress: submit, loading: saving || uploading,
        disabled: (invalid && attempted) || (!!editing && unchanged), testID: "co-incident-form-submit" }}
      secondary={{ label: "Cancelar", onPress: onClose }}>
      <View style={{ gap: space[4] }}>
        {error ? <Banner tone="error" message={error} testID="co-incident-form-error" /> : null}
        <TextField label="¿Qué pasa?" required testID="co-incident-form-title" value={title} onChangeText={setTitle} maxLength={INCIDENT_TITLE_MAX}
          onBlur={() => setTouched(true)} errorText={touched || attempted ? titleProblem ?? undefined : undefined}
          placeholder="Ej. Se fundió la luz del pasillo" />
        <TextField label="Detalles (opcional)" kind="multiline" testID="co-incident-form-details" value={details} onChangeText={setDetails}
          maxLength={INCIDENT_DETAILS_MAX} errorText={detailsProblem ?? undefined} helperText={`${details.length}/${INCIDENT_DETAILS_MAX}`}
          placeholder="Dónde está y desde cuándo pasa" />
        {!editing ? (
          <View style={{ gap: space[2] }}>
            <Text style={[type.label, { color: color.text.primary }]}>{`Fotos (opcional, hasta ${MAX_INCIDENT_PHOTOS})`}</Text>
            {photos.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3] }}>
                {photos.map((p, i) => (
                  <View key={p.tempId} testID={`co-incident-photo-${i}`} style={{ alignItems: "center", gap: space[1] }}>
                    <PhotoThumb file={p.file} />
                    <IconButton icon="close" accessibilityLabel={`Quitar foto ${p.file.name}`} testID={`co-incident-photo-remove-${i}`}
                      onPress={() => setPhotos((all) => all.filter((x) => x.tempId !== p.tempId))} />
                  </View>
                ))}
              </View>
            ) : null}
            {photos.length < MAX_INCIDENT_PHOTOS ? (
              <View style={{ alignItems: "flex-start" }}>
                <Button label="Agregar foto" icon="camera-outline" variant="secondary" loading={picking} loadingLabel="Abriendo…"
                  testID="co-incident-photo-add" onPress={addPhoto} />
              </View>
            ) : null}
            {photoError ? <Text testID="co-incident-photo-error" style={[type.caption, { color: color.feedback.error.fg }]}>{photoError}</Text>
              : <Text style={[type.caption, { color: color.text.muted }]}>JPG, PNG o WEBP de hasta 10 MB.</Text>}
          </View>
        ) : null}
      </View>
    </Dialog>
  );
}

function PhotoThumb({ file }: { file: PickedEvidence }) {
  return (
    <Image source={{ uri: file.uri }} accessibilityLabel={`Foto ${file.name}`}
      style={{ width: 72, height: 72, borderRadius: radius.md, backgroundColor: color.bg.sunken }} />
  );
}

/* ------------------------------ detalle ------------------------------ */

export function IncidentDetailDialog({ incident, boardId, onClose, onEdit }: {
  incident: IncidentDto | null; boardId: string; onClose: () => void; onEdit: (t: IncidentDto) => void;
}) {
  const photos = useSource<AttachmentDto[]>(incident ? `${boardId}:${incident.id}` : null,
    async () => (await listAttachments(boardId, incident!.id)).filter(isImage), "fotos de la incidencia");
  const [viewer, setViewer] = useState<number | null>(null);
  if (!incident) return null;
  const open = incident.status === "OPEN";
  return (
    <>
      <Dialog visible={!!incident && viewer === null} scrollable testID="co-incident-detail" title={incident.title || "Incidencia"} onClose={onClose}
        secondary={{ label: "Cerrar", onPress: onClose, testID: "co-incident-detail-close" }}>
        <View style={{ gap: space[4] }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], flexWrap: "wrap" }}>
            <StatusBadge status={incident.status} map={incidentStatus} testID="co-incident-detail-status" />
            {incident.createdAt ? <Text style={[type.caption, { color: color.text.muted }]}>{`Reportada el ${formatDateTime(incident.createdAt)}`}</Text> : null}
          </View>
          <Text testID="co-incident-detail-description" style={[type.body, { color: color.text.secondary }]}>
            {incident.description?.trim() ? incident.description : "Sin detalles."}
          </Text>
          <View style={{ gap: space[2] }}>
            <Text style={[type.label, { color: color.text.primary }]}>Fotos</Text>
            {photos.error && !photos.data ? (
              <ErrorState compact testID="co-incident-photos-error" message="No pudimos cargar las fotos." onRetry={photos.reload} />
            ) : !photos.data ? (
              <View style={{ flexDirection: "row", gap: space[3] }}><Skeleton width={96} height={96} radius={radius.md} /><Skeleton width={96} height={96} radius={radius.md} /></View>
            ) : photos.data.length === 0 ? (
              <Text style={[type.caption, { color: color.text.muted }]}>Este reporte no tiene fotos.</Text>
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3] }}>
                {photos.data.map((a, i) => (
                  <Pressable key={a.id} testID={`co-incident-detail-photo-${a.id}`} onPress={() => setViewer(i)} accessibilityRole="button"
                    accessibilityLabel={`Ver foto ${i + 1} de ${photos.data!.length}`}
                    style={(s: any) => [{ borderRadius: radius.md, overflow: "hidden" }, webFocus(!!s.focused)]}>
                    <AuthImage fileKey={a.key} accessibilityLabel={`Foto ${i + 1}`} style={{ width: 96, height: 96 }} />
                  </Pressable>
                ))}
              </View>
            )}
          </View>
          {open ? (
            <View style={{ gap: space[2], alignItems: "flex-start" }}>
              <Text style={[type.caption, { color: color.text.muted }]}>Te avisaremos aquí cuando la administración la atienda.</Text>
              <Button label="Editar" icon="create-outline" variant="secondary" testID="co-incident-edit" onPress={() => onEdit(incident)} />
            </View>
          ) : null}
        </View>
      </Dialog>
      <EvidenceViewer items={photos.data ?? []} index={viewer ?? 0} visible={viewer !== null} onClose={() => setViewer(null)}
        userName={() => "Tú"} captionFor={(a) => `Foto del reporte · ${formatDateTime(a.createdAt)}`} />
    </>
  );
}
