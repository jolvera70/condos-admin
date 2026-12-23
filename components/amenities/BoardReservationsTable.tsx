// components/amenities/BoardReservationsTable.tsx — UI-PERSONAL V-4, pestaña Reservaciones: UNA petición por periodo
// para todas las áreas del condominio (antes había que entrar área por área), filtros de periodo (hoy en CDMX, tope de
// 92 días), área y estado, nombres de unidad en lugar de ids y cancelación con confirmación.
import React, { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import {
  Banner, Button, Card, DataTable, DateField, Dialog, EmptyState, ErrorState, FilterBar, LoadingState, Select, StatusBadge,
  color, formatDate, reservationStatus, space, type, useToast,
} from "@/theme";
import { RowMenu, useRowMenu } from "../boards/RowMenu";
import { BoardForbiddenContent } from "../boards/useBoardScope";
import { todayCdmx } from "../tasks/logic";
import { apiAuth } from "../../lib/api";
import {
  AmenityDto, PeriodKind, ReservationDto, canCancelReservation, reservationDisplayStatus, reservationRange, sortReservations,
} from "../../lib/amenities";
import { useSource } from "../../lib/useSource";

const PERIODS: { value: PeriodKind; label: string }[] = [
  { value: "today", label: "Hoy" }, { value: "next7", label: "Próximos 7 días" }, { value: "month", label: "Este mes" },
  { value: "next30", label: "Próximos 30 días" }, { value: "custom", label: "Personalizado" },
];
type StatusFilter = "confirmed" | "cancelled" | "all";

export function BoardReservationsTable({ boardId, amenities, amenityFilter, onAmenityFilter, canCancel }: {
  boardId: string; amenities: AmenityDto[]; amenityFilter: string; onAmenityFilter: (id: string) => void; canCancel: boolean;
}) {
  const toast = useToast();
  const today = todayCdmx();
  const [kind, setKind] = useState<PeriodKind>("next7");
  const [custom, setCustom] = useState({ from: today, to: today });
  const [status, setStatus] = useState<StatusFilter>("confirmed");
  const range = reservationRange(kind, today, custom);
  const rangeKey = "error" in range ? null : `${boardId}:${range.from}:${range.to}`;

  const src = useSource<ReservationDto[]>(rangeKey, async () => {
    if ("error" in range) return [];
    const raw: any = await apiAuth(`/board/boards/${encodeURIComponent(boardId)}/reservations?from=${range.from}&to=${range.to}`, "GET");
    return (Array.isArray(raw) ? raw : raw?.content ?? []).map((r: any) => ({ ...r, id: String(r.id) }));
  }, "board reservations");
  const unitsSrc = useSource<Record<string, string>>(boardId ? `res-units:${boardId}` : null, async () => {
    const raw: any = await apiAuth(`/board/boards/${encodeURIComponent(boardId)}/units?includeInactive=true&size=500`, "GET");
    const map: Record<string, string> = {};
    for (const u of Array.isArray(raw) ? raw : raw?.content ?? []) map[String(u.id)] = String(u.identifier ?? "");
    return map;
  }, "reservation units");
  const unitName = (id?: string | null) => (unitsSrc.error && !unitsSrc.data ? "—" : (id && unitsSrc.data?.[id]) || (unitsSrc.data ? "Unidad no encontrada" : "—"));
  // OC-REV-06: en la columna "Unidad" basta "No encontrada" (el texto largo se cortaba a 1366 px)
  const unitCell = (id?: string | null) => { const n = unitName(id); return n === "Unidad no encontrada" ? "No encontrada" : n; };
  const amenityName = (id?: string | null) => amenities.find((a) => a.id === id)?.name || "Área común";

  const [cancelledLocal, setCancelledLocal] = useState<Set<string>>(new Set());
  useEffect(() => setCancelledLocal(new Set()), [src.data]);
  const all = useMemo(() => sortReservations((src.data ?? []).map((r) => (cancelledLocal.has(r.id) ? { ...r, status: "CANCELLED" } : r))), [src.data, cancelledLocal]);
  const rows = all.filter((r) => !amenityFilter || r.amenityId === amenityFilter)
    .filter((r) => (status === "all" ? true : status === "cancelled" ? r.status === "CANCELLED" : r.status === "CONFIRMED"));

  const [cancelling, setCancelling] = useState<ReservationDto | null>(null);
  const [busy, setBusy] = useState(false);
  const menu = useRowMenu<ReservationDto>();
  const confirmCancel = async () => {
    if (!cancelling || busy) return;
    setBusy(true);
    try {
      await apiAuth(`/board/reservations/${encodeURIComponent(cancelling.id)}/cancel`, "PATCH");
      setCancelledLocal((s) => new Set(s).add(cancelling.id));
      setCancelling(null);
      toast.show("Reservación cancelada");
    } catch (e: any) {
      console.warn("[BoardReservationsTable] falló cancelar", e?.status ?? "");
      toast.show(e?.status === 403 ? "No tienes permiso para hacer este cambio." : "No pudimos cancelar la reservación. Inténtalo de nuevo.", "error");
    } finally {
      setBusy(false);
    }
  };
  const cancellable = (r: ReservationDto) => canCancel && canCancelReservation(r, today);
  const hours = (r: ReservationDto) => (r.startTime ? `${r.startTime}${r.endTime ? `–${r.endTime}` : ""}` : "Todo el día");

  const table = () => {
    if ("error" in range) return null;
    if (src.error === "forbidden") return <BoardForbiddenContent />; // S10-04 (ARQ-51)
    if (src.error && !src.data) return <ErrorState testID="reservations-error" message="No pudimos cargar las reservaciones." onRetry={src.reload} />;
    if (!src.data) return <LoadingState testID="reservations-loading" rows={4} />;
    if (!rows.length) {
      return <EmptyState testID="reservations-empty" icon="calendar-outline" title="No hay reservaciones en este periodo"
        action={kind !== "next30" ? { label: "Ver próximos 30 días", onPress: () => setKind("next30") } : undefined} />;
    }
    return (
      <DataTable testID="reservations-table" accessibilityLabel="Reservaciones" rows={rows} rowKey={(r) => r.id}
        columns={[
          { key: "date", header: "Fecha", flex: 1.2, render: (r) => (
            <View style={{ gap: 2 }}>
              <Text style={[type.body, { color: color.text.primary }]}>{formatDate(r.date)}</Text>
              <Text style={[type.caption, { color: color.text.muted }]}>{hours(r)}</Text>
            </View>
          ) },
          { key: "amenity", header: "Área", flex: 1.3, render: (r) => <Text numberOfLines={1} style={[type.body, { color: color.text.primary }]}>{amenityName(r.amenityId)}</Text> },
          { key: "unit", header: "Unidad", flex: 1.2, render: (r) => <Text numberOfLines={1} style={[type.body, { color: color.text.secondary }]}>{unitCell(r.unitId)}</Text> },
          { key: "people", header: "Personas", flex: 0.8, align: "right", render: (r) => <Text style={[type.body, { color: color.text.secondary }]}>{r.peopleCount ?? "—"}</Text> },
          { key: "note", header: "Nota", flex: 1.3, render: (r) => <Text numberOfLines={1} style={[type.body, { color: r.note ? color.text.secondary : color.text.muted }]}>{r.note || "—"}</Text> },
          { key: "status", header: "Estado", flex: 1.1, render: (r) => <StatusBadge status={reservationDisplayStatus(r, today)} map={reservationStatus} size="sm" testID={`reservation-status-${r.id}`} /> },
          { key: "action", header: "Acción", flex: 1.1, align: "right", render: (r) => cancellable(r)
            ? <Button testID={`reservation-cancel-${r.id}`} label="Cancelar" variant="secondary" accessibilityLabel={`Cancelar reservación de ${unitName(r.unitId)}`} onPress={() => setCancelling(r)} />
            : null },
        ]}
        mobileRow={(r) => ({
          title: `${amenityName(r.amenityId)} · ${unitName(r.unitId)}`,
          subtitle: `${formatDate(r.date)} · ${hours(r)}`,
          trailing: <StatusBadge status={reservationDisplayStatus(r, today)} map={reservationStatus} size="sm" />,
          onPress: cancellable(r) ? () => menu.open(r.id, r, 1) : undefined,
        })} />
    );
  };

  return (
    <View style={{ gap: space[4] }}>
      <FilterBar>
        <Select label="Periodo" testID="reservations-period" value={kind} onChange={(v) => setKind(v as PeriodKind)} options={PERIODS} />
        <Select label="Área" testID="reservations-amenity" value={amenityFilter} onChange={onAmenityFilter}
          options={[{ value: "", label: "Todas las áreas" }, ...amenities.map((a) => ({ value: a.id, label: a.name || "Área común" }))]} />
        <Select label="Estado" testID="reservations-status" value={status} onChange={(v) => setStatus(v as StatusFilter)}
          options={[{ value: "confirmed", label: "Confirmadas" }, { value: "cancelled", label: "Canceladas" }, { value: "all", label: "Todas" }]} />
      </FilterBar>
      {kind === "custom" ? (
        <FilterBar>
          <DateField label="Desde" testID="reservations-from" value={custom.from} onChange={(v) => setCustom((c) => ({ ...c, from: v }))} />
          <DateField label="Hasta" testID="reservations-to" value={custom.to} onChange={(v) => setCustom((c) => ({ ...c, to: v }))}
            errorText={"error" in range ? range.error : undefined} />
        </FilterBar>
      ) : null}
      {unitsSrc.error && !unitsSrc.data ? (
        <Banner testID="reservations-units-warning" tone="warning" message="No pudimos cargar los nombres de las unidades."
          action={{ label: "Reintentar", onPress: unitsSrc.reload }} />
      ) : null}
      <Card padding="none">{table()}</Card>
      <RowMenu menu={menu} testID="reservation-menu" title={(r) => `${amenityName(r.amenityId)} · ${unitName(r.unitId)}`}
        items={(r) => [{ label: "Cancelar reservación", icon: "close-circle-outline", tone: "danger", testID: `reservation-cancel-${r.id}`, onPress: () => setCancelling(r) }]} />
      <Dialog visible={!!cancelling} destructive testID="reservation-cancel-dialog" title={`¿Cancelar la reservación de ${unitName(cancelling?.unitId)}?`}
        onClose={() => setCancelling(null)}
        primary={{ label: "Cancelar reservación", onPress: confirmCancel, loading: busy, testID: "reservation-cancel-confirm" }}
        secondary={{ label: "Volver", onPress: () => setCancelling(null) }}>
        {cancelling ? `${amenityName(cancelling.amenityId)}, ${formatDate(cancelling.date)}${cancelling.startTime ? ` de ${cancelling.startTime} a ${cancelling.endTime ?? ""}` : ""}. El horario quedará libre para otras unidades.` : ""}
      </Dialog>
    </View>
  );
}
