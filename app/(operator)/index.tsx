// app/(operator)/index.tsx
// S5-02 (ARQ-29): inicio del operativo migrado a @/theme (sin colores literales, sin emojis, contraste AA).
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import Head from "expo-router/head";
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import {
  Button, Card, EmptyState, IconButton, KpiCard, LoadingState, Menu, PageHeader, Screen,
  color, layout, radius, space, timeAgo, type, webFocus,
} from "@/theme";
import { apiAuth } from "../../lib/api";
import { currentPeriod } from "../../lib/billingStats";
import { useApp } from "../../lib/store";

type Board = { id: string; name: string };
type Task = { id: string; boardId: string; title: string; status: string; createdAt?: string };

const ISSUE_ICONS: (keyof typeof Ionicons.glyphMap)[] = ["water-outline", "bulb-outline", "lock-closed-outline", "leaf-outline", "construct-outline"];
function issueIcon(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  return ISSUE_ICONS[Math.abs(hash) % ISSUE_ICONS.length];
}

/** Las métricas del inicio son complementarias: si una falla, se registra y esa tarjeta queda en "—". */
function soft<T>(label: string, p: Promise<T>): Promise<T | null> {
  return p.catch((e: any) => {
    console.warn(`[OperatorDashboard] falló ${label}`, e?.status ?? "", e?.message ?? e);
    return null;
  });
}

export default function OperatorDashboard() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isMobile = width < layout.breakpointMobile;
  const { me } = useApp();
  const orgId = (me as any)?.orgId ?? me?.orgs?.[0]?.orgId ?? "";
  const shortName = me?.email ? me.email.split("@")[0] : "";

  const [boards, setBoards] = useState<Board[]>([]);
  const [boardId, setBoardId] = useState("");
  const [boardPickerOpen, setBoardPickerOpen] = useState(false);
  const [loadingBoards, setLoadingBoards] = useState(true);

  const [openTasks, setOpenTasks] = useState<Task[]>([]);
  const [pendingChargesCount, setPendingChargesCount] = useState<number | null>(null);
  const [collectionPct, setCollectionPct] = useState<number | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    if (!orgId) return;
    (async () => {
      setLoadingBoards(true);
      try {
        const raw = await apiAuth(`/board/boards?page=0&size=1000&orgId=${encodeURIComponent(orgId)}`, "GET");
        const list = Array.isArray(raw) ? raw : raw?.content ?? [];
        const arr: Board[] = list.map((b: any) => ({ id: String(b.id), name: String(b.name ?? b.id) }));
        setBoards(arr);
        if (arr.length && !boardId) setBoardId(arr[0].id);
      } catch (e: any) {
        console.warn("[OperatorDashboard] falló board/boards", e?.status ?? "", e?.message ?? e);
      } finally {
        setLoadingBoards(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  const load = useCallback(async () => {
    if (!orgId || !boardId) return;
    setLoadingDetail(true);
    try {
      const [tasksRaw, pendingRaw, overdueRaw, collRaw] = await Promise.all([
        soft("board/tasks", apiAuth(
          `/board/tasks?orgId=${encodeURIComponent(orgId)}&assigneeId=me&status=OPEN&size=200`,
          "GET"
        )),
        soft("billing/charges PENDING", apiAuth(
          `/billing/charges?orgId=${encodeURIComponent(orgId)}&boardId=${encodeURIComponent(boardId)}&status=PENDING&size=1`,
          "GET"
        )),
        soft("billing/charges OVERDUE", apiAuth(
          `/billing/charges?orgId=${encodeURIComponent(orgId)}&boardId=${encodeURIComponent(boardId)}&status=OVERDUE&size=1`,
          "GET"
        )),
        // S1-15: OPERATIVO no tiene acceso a la cobranza de toda la org
        // (collection-by-board es solo ADMIN/SUPERVISOR). Usa la vista de SU colonia,
        // autorizada en billing para staff del board (incluye OPERATIVO).
        soft("billing/stats/collection-by-board/mine", apiAuth(
          `/billing/stats/collection-by-board/mine?orgId=${encodeURIComponent(orgId)}&boardId=${encodeURIComponent(boardId)}&period=${currentPeriod()}`,
          "GET"
        )),
      ]);

      const allTasks: Task[] = (tasksRaw?.content ?? (Array.isArray(tasksRaw) ? tasksRaw : [])).map(
        (t: any) => ({
          id: String(t.id),
          boardId: String(t.boardId),
          title: String(t.title ?? ""),
          status: t.status,
          createdAt: t.createdAt,
        })
      );
      setOpenTasks(allTasks.filter((t) => t.boardId === boardId));

      const pendingTotal = typeof pendingRaw?.totalElements === "number" ? pendingRaw.totalElements : 0;
      const overdueTotal = typeof overdueRaw?.totalElements === "number" ? overdueRaw.totalElements : 0;
      setPendingChargesCount(pendingTotal + overdueTotal);

      const row = collRaw && String((collRaw as any).boardId) === boardId ? (collRaw as any) : null;
      setCollectionPct(row ? Number(row.percentage) : null);
    } finally {
      setLoadingDetail(false);
    }
  }, [orgId, boardId]);

  useEffect(() => {
    load();
  }, [load]);

  const atender = async (taskId: string) => {
    try {
      await apiAuth(`/board/tasks/${taskId}/status`, "PATCH", { status: "IN_PROGRESS" });
      setOpenTasks((prev) => prev.filter((t) => t.id !== taskId));
    } catch (e: any) {
      // si falla, se registra y se refleja al recargar
      console.warn("[OperatorDashboard] falló atender tarea", e?.status ?? "", e?.message ?? e);
      load();
    }
  };

  const selectedBoardName = boards.find((b) => b.id === boardId)?.name ?? "—";
  const busy = loadingBoards || loadingDetail;

  return (
    <Screen testID="operator-home" maxWidth={1040}>
      <Head><title>Inicio · condomina</title></Head>
      <PageHeader
        title={`Hola${shortName ? `, ${shortName}` : ""}`}
        subtitle={`${boards.length} ${boards.length === 1 ? "condominio asignado" : "condominios asignados"}`}
        actions={
          <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
            {boards.length > 0 && (
              <Button testID="operator-board-picker" icon="home-outline" variant="secondary" label={selectedBoardName}
                accessibilityLabel={`Condominio: ${selectedBoardName}${boards.length > 1 ? ". Cambiar" : ""}`}
                onPress={() => boards.length > 1 && setBoardPickerOpen(true)} />
            )}
            <IconButton icon="notifications-outline" accessibilityLabel="Avisos" onPress={() => router.push("/(operator)/configuracion" as any)} />
            <IconButton icon="ellipsis-horizontal" accessibilityLabel="Más opciones" onPress={() => router.push("/(operator)/configuracion" as any)} />
          </View>
        }
      />

      <Menu visible={boardPickerOpen} onClose={() => setBoardPickerOpen(false)} testID="operator-board-menu"
        items={boards.map((b) => ({ label: b.name, icon: b.id === boardId ? "checkmark" : "business-outline", onPress: () => { setBoardId(b.id); setBoardPickerOpen(false); } }))} />

      {busy ? (
        <Card><LoadingState variant="cards" rows={3} /></Card>
      ) : boards.length === 0 ? (
        <Card><EmptyState icon="business-outline" title="Aún no tienes condominios asignados" description="Cuando tu empresa te asigne un condominio, aquí verás sus pendientes." /></Card>
      ) : (
        <View style={{ gap: space[6] }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[4] }}>
            <KpiCard testID="operator-kpi-tasks" label="Incidencias sin atender" icon="chatbubble-ellipses-outline" value={String(openTasks.length)} tone={openTasks.length > 0 ? "warning" : "neutral"} />
            <KpiCard testID="operator-kpi-charges" label="Pagos por registrar" icon="cash-outline" value={pendingChargesCount !== null ? String(pendingChargesCount) : "—"} tone={pendingChargesCount ? "warning" : "neutral"} />
            <KpiCard testID="operator-kpi-collection" label="Cobranza del condominio" icon="trending-up-outline" value={collectionPct !== null ? `${collectionPct} %` : "—"} tone="success" />
          </View>

          <View style={{ flexDirection: isMobile ? "column" : "row", gap: space[4], alignItems: isMobile ? "stretch" : "flex-start" }}>
            <View style={{ flex: 1, gap: space[3] }}>
              <Text accessibilityRole="header" style={[type.h3, { color: color.text.primary }]}>Acciones rápidas</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3] }}>
                <QuickAction icon="cash-outline" label="Registrar pago" highlight onPress={() => router.push("/(operator)/pagos" as any)} />
                <QuickAction icon="chatbubble-ellipses-outline" label="Atender incidencia" onPress={() => router.push("/(ops)/tasks" as any)} />
                <QuickAction icon="megaphone-outline" label="Publicar comunicado" onPress={() => router.push("/(operator)/comunicados" as any)} />
                <QuickAction icon="calendar-outline" label="Ver reservas" onPress={() => router.push("/(operator)/reservas" as any)} />
              </View>
            </View>

            <View style={{ flex: isMobile ? undefined : 1.4 }}>
              <Card title="Incidencias sin atender" testID="operator-tasks" action={{ label: "Ver todos", onPress: () => router.push("/(ops)/tasks" as any) }}>
                {openTasks.length === 0 ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: space[3], minHeight: 56 }}>
                    <Ionicons name="checkmark-done" size={22} color={color.feedback.success.fg} />
                    <Text style={[type.body, { color: color.text.secondary, flexShrink: 1 }]}>No tienes incidencias sin atender en este condominio.</Text>
                  </View>
                ) : (
                  <View style={{ gap: space[2] }}>
                    {openTasks.slice(0, 4).map((t) => (
                      <View key={t.id} style={{ flexDirection: "row", alignItems: "center", gap: space[3], borderWidth: 1, borderColor: color.border.subtle, borderRadius: radius.md, padding: space[3] }}>
                        <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: color.action.subtleBg, alignItems: "center", justifyContent: "center" }}>
                          <Ionicons name={issueIcon(t.id)} size={18} color={color.action.subtleText} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.primary }]}>{t.title}</Text>
                          <Text style={[type.caption, { color: color.text.muted }]}>{`Reportado ${timeAgo(t.createdAt)}`}</Text>
                        </View>
                        <Button label="Atender" variant="secondary" onPress={() => atender(t.id)} />
                      </View>
                    ))}
                  </View>
                )}
              </Card>
            </View>
          </View>
        </View>
      )}
    </Screen>
  );
}

function QuickAction({ icon, label, onPress, highlight }: {
  icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; highlight?: boolean;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={(s: any) => [{
        width: 150, minHeight: 88, borderRadius: radius.lg, padding: space[4], gap: space[2],
        backgroundColor: highlight ? color.action.subtleBg : color.bg.surface,
        borderWidth: 1, borderColor: highlight ? color.action.secondaryBorder : color.border.subtle,
      }, s.hovered ? { borderColor: color.border.control } : null, webFocus(!!s.focused)]}>
      <Ionicons name={icon} size={20} color={highlight ? color.action.subtleText : color.text.secondary} />
      <Text style={[type.label, { color: highlight ? color.action.subtleText : color.text.primary }]}>{label}</Text>
    </Pressable>
  );
}
