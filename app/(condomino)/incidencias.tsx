// app/(condomino)/incidencias.tsx — UI-CONDOMINO CO-1 (ui-op-cond.md): reportes del condómino en el condominio de la
// unidad elegida en el shell (OC-6; antes un selector local que arrancaba en `units[0]` y la lista de toda la org).
// Pestañas Abiertas / Cerradas, detalle con fotos en un Dialog, reportar y editar en Dialogs. D-6: un error al cargar
// se ve como error, nunca como "sin reportes".
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { Button, Card, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge, Tabs, color, incidentStatus, space, timeAgo, type, useToast } from "@/theme";
import { CondominoScreen } from "../../components/condomino/CondominoScreen";
import { IncidentDetailDialog, IncidentFormDialog } from "../../components/incidents/IncidentDialogs";
import { apiAuth } from "../../lib/api";
import type { MyUnit } from "../../lib/condomino";
import { type IncidentDto, incidentsOfBoard, isOpenIncident } from "../../lib/incidents";
import { landingRouteFor } from "../../lib/roles";
import { useApp } from "../../lib/store";
import { useSource } from "../../lib/useSource";

type Tab = "open" | "closed";

function Incidents({ unit }: { unit: MyUnit }) {
  const toast = useToast();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const tab: Tab = params.tab === "closed" ? "closed" : "open";
  const src = useSource<IncidentDto[]>(`${unit.orgId}:${unit.boardId}`, async () => {
    // S11-02/S11-03: el servidor filtra por condominio y por las unidades de la persona (ya no las 100 de toda la org)
    const raw: any = await apiAuth(`/board/tasks?orgId=${encodeURIComponent(unit.orgId)}&reportedBy=me&boardId=${encodeURIComponent(unit.boardId)}&size=100&sortBy=createdAt&dir=DESC`, "GET");
    return (Array.isArray(raw) ? raw : raw?.content ?? []).map((t: any) => ({ ...t, id: String(t.id) }));
  }, "incidencias reportadas");
  const mine = useMemo(() => incidentsOfBoard(src.data ?? [], unit.boardId, unit.id), [src.data, unit.boardId, unit.id]);
  const open = mine.filter(isOpenIncident);
  const closed = mine.filter((t) => !isOpenIncident(t));
  const rows = tab === "closed" ? closed : open;

  const [form, setForm] = useState<{ editing: IncidentDto | null } | null>(null);
  const [detail, setDetail] = useState<IncidentDto | null>(null);
  const report = () => setForm({ editing: null });

  const body = () => {
    if (src.error && !src.data) return <Card><ErrorState testID="co-incidents-error" message="No pudimos cargar tus reportes." onRetry={src.reload} /></Card>;
    if (!src.data) return <LoadingState testID="co-incidents-loading" variant="cards" rows={3} />;
    return (
      <View style={{ gap: space[4] }}>
        <Tabs<Tab> value={tab} onChange={(v) => router.setParams({ tab: v } as any)} items={[
          { value: "open", label: "Abiertas", count: open.length, testID: "co-incidents-tab-open" },
          { value: "closed", label: "Cerradas", count: closed.length, testID: "co-incidents-tab-closed" },
        ]} />
        {rows.length === 0 ? (
          <Card>
            {tab === "open" ? (
              <EmptyState testID="co-incidents-empty" icon="construct-outline" title="No tienes incidencias abiertas"
                description="Si algo no funciona en tu condominio, repórtalo aquí." action={{ label: "Reportar incidencia", onPress: report }} />
            ) : (
              <EmptyState testID="co-incidents-empty" icon="checkmark-done-outline" title="Aún no tienes incidencias cerradas"
                description="Aquí verás tus reportes resueltos o cancelados." />
            )}
          </Card>
        ) : rows.map((t) => (
          <Card key={t.id} testID={`co-incident-${t.id}`} onPress={() => setDetail(t)} style={{ minHeight: 72 }}
            accessibilityLabel={`${t.title || "Incidencia"}. ${incidentStatus[String(t.status)]?.label ?? "Sin estado"}. Ver detalle`}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: space[3], flexWrap: "wrap" }}>
              <Text style={[type.h3, { color: color.text.primary, flex: 1, minWidth: 160 }]} numberOfLines={2}>{t.title || "Sin título"}</Text>
              <StatusBadge status={t.status} map={incidentStatus} size="sm" testID={`co-incident-status-${t.id}`} />
            </View>
            <Text style={[type.caption, { color: color.text.muted }]}>{t.createdAt ? `Reportada ${timeAgo(t.createdAt)}` : "Reportada"}</Text>
            {t.description?.trim() ? <Text numberOfLines={2} style={[type.body, { color: color.text.secondary }]}>{t.description}</Text> : null}
          </Card>
        ))}
      </View>
    );
  };

  return (
    <>
      <PageHeader title="Incidencias" subtitle={`Reporta fallas de las áreas comunes o de tu unidad · Unidad ${unit.identifier}`}
        actions={<Button testID="co-incident-create" label="Reportar incidencia" icon="add" onPress={report} />} />
      {body()}
      <IncidentDetailDialog incident={detail} boardId={unit.boardId} onClose={() => setDetail(null)}
        onEdit={(t) => { setDetail(null); setForm({ editing: t }); }} />
      <IncidentFormDialog visible={!!form} unit={unit} editing={form?.editing ?? null} onClose={() => setForm(null)}
        onSaved={({ edited, photosPending }) => {
          if (!photosPending) setForm(null);
          toast.show(edited ? "Cambios guardados" : "Incidencia reportada");
          src.reload();
        }} />
    </>
  );
}

export default function IncidenciasCondomino() {
  // S11-07 (ARQ-60b): la URL vieja del operativo (`/incidencias`) lo lleva a la suya.
  const { me } = useApp();
  if (me && landingRouteFor(me) === "/(operator)") return <Redirect href={"/operativo/incidencias" as any} />;
  return (
    <CondominoScreen testID="co-incidents" title="Incidencias" subtitle="Reporta fallas de las áreas comunes o de tu unidad">
      {(unit) => <Incidents key={unit.id} unit={unit} />}
    </CondominoScreen>
  );
}
