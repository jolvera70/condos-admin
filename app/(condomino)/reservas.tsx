// app/(condomino)/reservas.tsx — UI-CONDOMINO CO-2 (ui-op-cond.md): áreas comunes del condominio de la unidad elegida en
// el shell (OC-6) y sus reservaciones. Pestañas "Reservar" (rejilla de áreas con sus reglas) y "Mis reservas" (solo
// de esa unidad: próximas y, plegadas, anteriores y canceladas). Reservar y cambiar en ReservationDialog; cancelar con
// confirmación. Fechas de negocio en CDMX. D-6 por fuente.
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import {
  Badge, Banner, Button, Card, Dialog, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge, Tabs, color, layout,
  reservationStatus, space, type, useToast,
} from "@/theme";
import { ReservationDialog } from "../../components/amenities/ReservationDialog";
import { CondominoScreen } from "../../components/condomino/CondominoScreen";
import { todayCdmx } from "../../components/tasks/logic";
import { apiAuth } from "../../lib/api";
import {
  type AmenityDto, type ReservationDto, amenityRules, dayLabel, reservationDisplayStatus, splitMyReservations, timeRangeLabel,
} from "../../lib/amenities";
import type { MyUnit } from "../../lib/condomino";
import { landingRouteFor } from "../../lib/roles";
import { useApp } from "../../lib/store";
import { useSource } from "../../lib/useSource";

type Tab = "book" | "mine";
const list = (raw: any) => (Array.isArray(raw) ? raw : raw?.content ?? []);

function Reservations({ unit }: { unit: MyUnit }) {
  const toast = useToast();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const twoCols = width >= layout.breakpointMobile;
  const params = useLocalSearchParams<{ tab?: string }>();
  const tab: Tab = params.tab === "mine" ? "mine" : "book";
  const setTab = (v: Tab) => router.setParams({ tab: v } as any);
  const today = todayCdmx();

  const amenitiesSrc = useSource<AmenityDto[]>(`amenities:${unit.boardId}`, async () =>
    list(await apiAuth(`/board/boards/${encodeURIComponent(unit.boardId)}/amenities`, "GET")).map((a: any) => ({ ...a, id: String(a.id) })),
  "áreas comunes");
  const mineSrc = useSource<ReservationDto[]>(`mine:${unit.id}`, async () =>
    list(await apiAuth("/board/reservations/mine", "GET")).map((r: any) => ({ ...r, id: String(r.id) })), "mis reservaciones");

  const active = useMemo(() => (amenitiesSrc.data ?? []).filter((a) => a.status !== "INACTIVE")
    .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "es")), [amenitiesSrc.data]);
  const byId = useMemo(() => new Map((amenitiesSrc.data ?? []).map((a) => [a.id, a])), [amenitiesSrc.data]);
  const { upcoming, past } = useMemo(() => splitMyReservations(mineSrc.data ?? [], unit.id, today), [mineSrc.data, unit.id, today]);
  const areaName = (r: ReservationDto) => byId.get(String(r.amenityId))?.name || "Área común";

  const [booking, setBooking] = useState<{ amenity: AmenityDto; existing: ReservationDto | null } | null>(null);
  const [cancelling, setCancelling] = useState<ReservationDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPast, setShowPast] = useState(false);

  const confirmCancel = async () => {
    if (!cancelling || busy) return;
    setBusy(true);
    try {
      await apiAuth(`/board/reservations/${encodeURIComponent(cancelling.id)}/cancel`, "PATCH");
      setCancelling(null);
      toast.show("Reservación cancelada");
      mineSrc.reload();
    } catch (e: any) {
      console.warn("[reservas] falló cancelar", e?.status ?? "");
      toast.show(e?.status === 403 ? "No tienes permiso para hacer este cambio." : "No pudimos cancelar la reservación. Inténtalo de nuevo.", "error");
    } finally {
      setBusy(false);
    }
  };

  const bookTab = () => {
    if (amenitiesSrc.error && !amenitiesSrc.data) {
      return <Card><ErrorState testID="co-amenities-error" message="No pudimos cargar las áreas comunes." onRetry={amenitiesSrc.reload} /></Card>;
    }
    if (!amenitiesSrc.data) return <LoadingState testID="co-amenities-loading" variant="cards" rows={2} />;
    if (active.length === 0) {
      return (
        <Card>
          <EmptyState testID="co-amenities-empty" icon="calendar-outline" title="Tu condominio aún no tiene áreas comunes para reservar"
            description="Cuando la administración dé de alta un área, podrás reservarla aquí." />
        </Card>
      );
    }
    return (
      <View style={{ flexDirection: twoCols ? "row" : "column", flexWrap: "wrap", gap: space[4] }}>
        {active.map((a) => (
          <Card key={a.id} testID={`co-amenity-${a.id}`} style={twoCols ? { flexBasis: "48%", flexGrow: 1 } : undefined}>
            <Text accessibilityRole="header" style={[type.h3, { color: color.text.primary }]}>{a.name || "Área común"}</Text>
            {a.description ? <Text style={[type.body, { color: color.text.secondary }]}>{a.description}</Text> : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
              {amenityRules(a).map((r) => <Badge key={r.label} size="sm" icon={r.icon as any} label={r.label} />)}
            </View>
            {a.notes ? <Text style={[type.caption, { color: color.text.muted }]}>{a.notes}</Text> : null}
            <View style={{ alignItems: "flex-start" }}>
              <Button testID={`co-amenity-book-${a.id}`} label="Reservar" icon="calendar-outline" accessibilityLabel={`Reservar ${a.name ?? "área común"}`}
                onPress={() => setBooking({ amenity: a, existing: null })} />
            </View>
          </Card>
        ))}
      </View>
    );
  };

  const reservationCard = (r: ReservationDto, canChange: boolean) => {
    const amenity = byId.get(String(r.amenityId));
    const who = `${r.peopleCount ?? 1} ${(r.peopleCount ?? 1) === 1 ? "persona" : "personas"}${r.note ? ` · ${r.note}` : ""}`;
    return (
      <Card key={r.id} testID={`co-res-${r.id}`}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: space[3], flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 180, gap: space[1] }}>
            <Text style={[type.h3, { color: color.text.primary }]}>{areaName(r)}</Text>
            <Text style={[type.body, { color: color.text.secondary }]}>{`${dayLabel(r.date)} · ${timeRangeLabel(r.startTime, r.endTime)}`}</Text>
            <Text numberOfLines={2} style={[type.caption, { color: color.text.muted }]}>{who}</Text>
          </View>
          <StatusBadge status={reservationDisplayStatus(r, today)} map={reservationStatus} size="sm" testID={`co-res-status-${r.id}`} />
        </View>
        {canChange ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
            {amenity ? (
              <Button testID={`co-res-edit-${r.id}`} label="Cambiar" icon="create-outline" variant="secondary"
                accessibilityLabel={`Cambiar la reservación de ${areaName(r)}`} onPress={() => setBooking({ amenity, existing: r })} />
            ) : null}
            <Button testID={`co-res-cancel-${r.id}`} label="Cancelar" icon="close-circle-outline" variant="ghost" tone="danger"
              accessibilityLabel={`Cancelar la reservación de ${areaName(r)}`} onPress={() => setCancelling(r)} />
          </View>
        ) : null}
      </Card>
    );
  };

  const mineTab = () => {
    if (mineSrc.error && !mineSrc.data) return <Card><ErrorState testID="co-mine-error" message="No pudimos cargar tus reservaciones." onRetry={mineSrc.reload} /></Card>;
    if (!mineSrc.data) return <LoadingState testID="co-mine-loading" variant="cards" rows={2} />;
    return (
      <View style={{ gap: space[4] }}>
        {amenitiesSrc.error && !amenitiesSrc.data ? (
          <Banner tone="warning" testID="co-mine-amenities-warning" message="No pudimos cargar los nombres de las áreas."
            action={{ label: "Reintentar", onPress: amenitiesSrc.reload }} />
        ) : null}
        <Text accessibilityRole="header" style={[type.h3, { color: color.text.primary }]}>Próximas</Text>
        {upcoming.length === 0 ? (
          <Card>
            <EmptyState testID="co-mine-empty" compact icon="calendar-outline" title="No tienes reservaciones próximas"
              action={{ label: "Reservar un área", onPress: () => setTab("book") }} />
          </Card>
        ) : upcoming.map((r) => reservationCard(r, true))}
        {past.length ? (
          <View style={{ gap: space[3] }}>
            <View style={{ alignItems: "flex-start" }}>
              <Button testID="co-mine-past-toggle" variant="ghost" icon={showPast ? "chevron-up" : "chevron-down"}
                label={`Anteriores y canceladas (${past.length})`} onPress={() => setShowPast((x) => !x)}
                accessibilityLabel={`${showPast ? "Ocultar" : "Mostrar"} reservaciones anteriores y canceladas`} />
            </View>
            {showPast ? past.map((r) => reservationCard(r, false)) : null}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <>
      <PageHeader title="Reservas" subtitle={`Áreas comunes de tu condominio · Unidad ${unit.identifier}`} />
      <View style={{ gap: space[4] }}>
        <Tabs<Tab> value={tab} onChange={setTab} items={[
          { value: "book", label: "Reservar", testID: "co-res-tab-book" },
          { value: "mine", label: "Mis reservas", count: mineSrc.data ? upcoming.length : undefined, testID: "co-res-tab-mine" },
        ]} />
        {tab === "book" ? bookTab() : mineTab()}
      </View>
      <ReservationDialog visible={!!booking} amenity={booking?.amenity ?? null} existing={booking?.existing ?? null} unit={unit}
        onClose={() => setBooking(null)}
        onDone={(edited) => { setBooking(null); toast.show(edited ? "Reservación actualizada" : "Reservación confirmada"); mineSrc.reload(); }} />
      <Dialog visible={!!cancelling} destructive testID="co-res-cancel-dialog" title="¿Cancelar tu reservación?" onClose={() => setCancelling(null)}
        primary={{ label: "Cancelar reservación", onPress: confirmCancel, loading: busy, testID: "co-res-cancel-confirm" }}
        secondary={{ label: "Volver", onPress: () => setCancelling(null) }}>
        {cancelling ? `${areaName(cancelling)}, ${dayLabel(cancelling.date)}${cancelling.startTime ? ` de ${cancelling.startTime}${cancelling.endTime ? ` a ${cancelling.endTime}` : ""}` : ""}. El horario quedará libre para otros vecinos.` : ""}
      </Dialog>
    </>
  );
}

export default function ReservasCondomino() {
  // S11-07 (ARQ-60b): la URL vieja del operativo (`/reservas`) lo lleva a la suya.
  const { me } = useApp();
  if (me && landingRouteFor(me) === "/(operator)") return <Redirect href={"/operativo/reservas" as any} />;
  return (
    <CondominoScreen testID="co-reservations" title="Reservas" subtitle="Áreas comunes de tu condominio">
      {(unit) => <Reservations key={unit.id} unit={unit} />}
    </CondominoScreen>
  );
}
