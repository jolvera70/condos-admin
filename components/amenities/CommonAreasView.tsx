// components/amenities/CommonAreasView.tsx — UI-PERSONAL V-4 (ui-op-cond.md): áreas comunes y reservaciones de un
// condominio, una sola vista con `mode`. Pestañas "Reservaciones" (todas las áreas en una petición) y "Áreas comunes".
// Operativo: crear área (OC-7) y cancelar reservaciones; no edita, activa ni desactiva. Admin / supervisor: gestión
// completa con pestañas internas Activas / Desactivadas (una carga con includeInactive).
// Verificado en el servidor (AmenityServiceImpl.changeStatus): desactivar NO cancela las reservaciones existentes.
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Text, View } from "react-native";
import {
  Badge, Button, Card, Dialog, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge, Tabs, amenityStatus, color, space, type,
  useToast, type MenuItem,
} from "@/theme";
import { AmenityFormDialog } from "./AmenityFormDialog";
import { BoardReservationsTable } from "./BoardReservationsTable";
import { BoardForbidden } from "../boards/useBoardScope";
import { ActionsButton, RowMenu, useRowMenu } from "../boards/RowMenu";
import type { ViewHeader } from "../boards/ScopedScreen";
import { apiAuth } from "../../lib/api";
import { AmenityDto, amenityRules } from "../../lib/amenities";
import { permsFor, type StaffMode } from "../../lib/staffPermissions";
import { useSource } from "../../lib/useSource";

type Tab = "reservations" | "amenities";
type AreaTab = "active" | "inactive";

export function CommonAreasView({ boardId, boardName, mode, header, initialTab, initialAmenityId }: {
  orgId: string; boardId: string; boardName: string; mode: StaffMode; header: ViewHeader; initialTab?: string; initialAmenityId?: string;
}) {
  const perms = permsFor(mode);
  const toast = useToast();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; areas?: string }>();
  const defaultTab: Tab = mode === "operativo" ? "reservations" : "amenities";
  const urlTab = params.tab ?? initialTab;
  const tab: Tab = urlTab === "reservations" || urlTab === "amenities" ? urlTab : defaultTab;
  const [amenityFilter, setAmenityFilter] = useState(initialAmenityId ?? "");

  const src = useSource<AmenityDto[]>(boardId ? `amenities:${boardId}:${mode}` : null, async () => {
    const raw: any = await apiAuth(`/board/boards/${encodeURIComponent(boardId)}/amenities${perms.seeInactiveAmenities ? "?includeInactive=true" : ""}`, "GET");
    return (Array.isArray(raw) ? raw : raw?.content ?? []).map((a: any) => ({ ...a, id: String(a.id) }));
  }, "amenities");
  const [local, setLocal] = useState<Record<string, string>>({});
  React.useEffect(() => setLocal({}), [src.data]);
  const all = useMemo(() => (src.data ?? []).map((a) => (local[a.id] ? { ...a, status: local[a.id] } : a))
    .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "es")), [src.data, local]);
  const active = all.filter((a) => a.status !== "INACTIVE");
  const inactive = all.filter((a) => a.status === "INACTIVE");
  const areaTab: AreaTab = perms.seeInactiveAmenities && params.areas === "inactive" && inactive.length ? "inactive" : "active";
  const shown = areaTab === "inactive" ? inactive : active;

  const [form, setForm] = useState<{ editing: AmenityDto | null } | null>(null);
  const [deactivating, setDeactivating] = useState<AmenityDto | null>(null);
  const [busy, setBusy] = useState(false);
  const menu = useRowMenu<AmenityDto>();

  const setStatus = async (a: AmenityDto, status: "ACTIVE" | "INACTIVE") => {
    setBusy(true);
    try {
      await apiAuth(`/board/amenities/${encodeURIComponent(a.id)}/status`, "PATCH", { status });
      setLocal((l) => ({ ...l, [a.id]: status }));
      setDeactivating(null);
      toast.show(status === "ACTIVE" ? "Área activada" : "Área desactivada");
    } catch (e: any) {
      console.warn("[CommonAreasView] falló cambiar estado", e?.status ?? "");
      toast.show(e?.status === 403 ? "No tienes permiso para hacer este cambio." : "No pudimos cambiar el área. Inténtalo de nuevo.", "error");
    } finally {
      setBusy(false);
    }
  };
  const menuItems = (a: AmenityDto): MenuItem[] => [
    { label: "Editar", icon: "create-outline", testID: `amenity-edit-${a.id}`, onPress: () => setForm({ editing: a }) },
    a.status === "INACTIVE"
      ? { label: "Activar", icon: "play-circle-outline", testID: `amenity-activate-${a.id}`, onPress: () => setStatus(a, "ACTIVE") }
      : { label: "Desactivar", icon: "pause-circle-outline", tone: "danger", testID: `amenity-deactivate-${a.id}`, onPress: () => setDeactivating(a) },
  ];
  const goTab = (t: Tab) => router.setParams({ tab: t } as any);

  const amenitiesBody = () => {
    if (src.error === "forbidden" && mode === "admin") return <BoardForbidden />;
    if (src.error && !src.data) return <Card><ErrorState testID="amenities-error" message="No pudimos cargar las áreas comunes." onRetry={src.reload} /></Card>;
    if (!src.data) return <LoadingState testID="amenities-loading" variant="cards" rows={3} />;
    if (!all.length) {
      return (
        <Card>
          <EmptyState testID="amenities-empty" icon="calendar-outline" title="Este condominio aún no tiene áreas comunes"
            action={perms.createAmenity ? { label: "Nueva área común", onPress: () => setForm({ editing: null }) } : undefined} />
        </Card>
      );
    }
    return (
      <View style={{ gap: space[4] }}>
        {perms.seeInactiveAmenities && inactive.length ? (
          <Tabs<AreaTab> value={areaTab} onChange={(v) => router.setParams({ areas: v } as any)} items={[
            { value: "active", label: "Activas", count: active.length, testID: "amenities-tab-active" },
            { value: "inactive", label: "Desactivadas", count: inactive.length, testID: "amenities-tab-inactive" },
          ]} />
        ) : null}
        {shown.map((a) => (
          <Card key={a.id} testID={`amenity-${a.id}`}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: space[3], flexWrap: "wrap" }}>
              <View style={{ flex: 1, minWidth: 200, gap: space[1] }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], flexWrap: "wrap" }}>
                  <Text accessibilityRole="header" style={[type.h3, { color: color.text.primary }]}>{a.name || "Área común"}</Text>
                  <StatusBadge status={a.status} map={amenityStatus} size="sm" testID={`amenity-status-${a.id}`} />
                </View>
                {a.description ? <Text numberOfLines={2} style={[type.body, { color: color.text.secondary }]}>{a.description}</Text> : null}
              </View>
              <View style={{ flexDirection: "row", gap: space[2], flexWrap: "wrap" }}>
                <Button testID={`amenity-reservations-${a.id}`} label="Ver reservaciones" variant="ghost" icon="calendar-outline"
                  accessibilityLabel={`Ver reservaciones de ${a.name}`} onPress={() => { setAmenityFilter(a.id); goTab("reservations"); }} />
                {perms.manageAmenity ? (
                  <ActionsButton menu={menu} rowKey={a.id} item={a} count={2} label={a.name || "área común"} testID={`amenity-menu-${a.id}`} />
                ) : null}
              </View>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
              {amenityRules(a).map((r) => <Badge key={r.label} size="sm" icon={r.icon} label={r.label} />)}
            </View>
          </Card>
        ))}
      </View>
    );
  };

  return (
    <>
      <PageHeader title={mode === "operativo" ? "Reservas" : "Áreas comunes"} subtitle={`Áreas comunes y reservaciones de ${boardName}.`}
        breadcrumb={header.breadcrumb}
        actions={<>{header.actionsLeft}{tab === "amenities" && perms.createAmenity
          ? <Button testID="amenity-create" label="Nueva área común" icon="add" onPress={() => setForm({ editing: null })} /> : null}</>} />
      <View style={{ gap: space[4] }}>
        <Tabs<Tab> value={tab} onChange={goTab} items={[
          { value: "reservations", label: "Reservaciones", testID: "common-tab-reservations" },
          { value: "amenities", label: "Áreas comunes", count: src.data ? (perms.seeInactiveAmenities ? all.length : active.length) : undefined, testID: "common-tab-amenities" },
        ]} />
        {tab === "reservations" ? (
          src.error === "forbidden" && mode === "admin" ? <BoardForbidden /> : (
            <BoardReservationsTable boardId={boardId} amenities={all} amenityFilter={amenityFilter} onAmenityFilter={setAmenityFilter}
              canCancel={perms.cancelReservation} />
          )
        ) : amenitiesBody()}
      </View>
      <RowMenu menu={menu} testID="amenity-menu" items={menuItems} title={(a) => a.name || "Área común"} />
      <AmenityFormDialog visible={!!form} editing={form?.editing ?? null} boardId={boardId} onClose={() => setForm(null)}
        onSaved={(edited) => { setForm(null); toast.show(edited ? "Cambios guardados" : "Área común creada"); src.reload(); }} />
      <Dialog visible={!!deactivating} destructive testID="amenity-deactivate-dialog" title={`¿Desactivar ${deactivating?.name ?? "el área"}?`}
        onClose={() => setDeactivating(null)}
        primary={{ label: "Desactivar", onPress: () => deactivating && setStatus(deactivating, "INACTIVE"), loading: busy, testID: "amenity-deactivate-confirm" }}
        secondary={{ label: "Cancelar", onPress: () => setDeactivating(null) }}>
        Los condóminos ya no podrán reservarla. Las reservaciones que ya existen no se cancelan.
      </Dialog>
    </>
  );
}
