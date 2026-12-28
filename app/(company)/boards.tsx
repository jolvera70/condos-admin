// app/(company)/boards.tsx
// UI-CONDOMINIOS (team/sprints/condominios-ui.md, Parte A): directorio de condominios con su estado del mes y
// accesos. "¿Cuál de mis condominios necesita algo y cómo entro rápido a él?". Tres fuentes en paralelo
// (board/boards una vez con archivados, billing/stats/summary del mes y board/reports a hoy), unidas por boardId
// en lib/boards.ts. Buscar, ordenar y cambiar de pestaña son locales. Un menú por condominio lleva a sus secciones;
// el ADMINISTRADOR además da de alta, edita, archiva (con confirmación) y activa. El SUPERVISOR ve sus condominios
// (lo filtra el servidor, S7-01/S7-05) sin alta, edición, supervisor ni archivar. La organización es la del JWT.
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import Head from "expo-router/head";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Dimensions, Pressable, Text, useWindowDimensions, View } from "react-native";
import {
  Badge, Banner, Button, Card, DataTable, Dialog, EmptyState, ErrorState, IconButton, LoadingState, Menu, PageHeader,
  Screen, Select, Skeleton, Tabs, TextField, color, layout, space, type, useToast, webFocus,
  type MenuItem,
} from "@/theme";
import { BoardFormDialog } from "../../components/boards/BoardFormDialog";
import { CollectionBar } from "../../components/boards/CollectionBar";
import { apiAuth } from "../../lib/api";
import { currentPeriod, periodLabel, periodMonth } from "../../lib/billingStats";
import {
  BOARD_SORTS, BoardItem, BoardSort, BoardVm, BoardWorkDto, isBoardSort, joinBoardRows, matchesBoard, percentOrDash,
  sortBoards, toBoardItems,
} from "../../lib/boards";
import { highestRoleInOrg } from "../../lib/rbac";
import { periodRange } from "../../lib/reports";
import { useApp } from "../../lib/store";
import type { BillingSummary } from "../../lib/types/api";
import { useSource } from "../../lib/useSource";
import { OrgGateScreen, useActiveOrg } from "../../components/admin/useActiveOrg";

type Tab = "active" | "archived";
const MENU_WIDTH = 260;

/** Menú anclado debajo (o arriba) del botón, sin salirse de la ventana. */
function placeMenu(r: { x: number; y: number; w: number; h: number }, items: number) {
  const win = Dimensions.get("window");
  const height = items * layout.minTouch + 64;
  const below = r.y + r.h + 4;
  const top = below + height <= win.height - space[2] ? below : Math.max(space[2], r.y - height - 4);
  const left = Math.min(Math.max(space[2], r.x + r.w - MENU_WIDTH), win.width - MENU_WIDTH - space[2]);
  return { top, left };
}

/** Celda pulsable que lleva a otra pantalla (role link, 44 px, foco visible). */
function CellLink({ testID, label, onPress, children }: { testID: string; label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="link" accessibilityLabel={label}
      style={(s: any) => [{ minHeight: layout.minTouch, justifyContent: "center", width: "100%", borderRadius: 6 }, webFocus(!!s.focused)]}>
      {children}
    </Pressable>
  );
}

export default function BoardsCompany() {
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ tab?: string; sort?: string }>();
  const { me } = useApp();
  const { width } = useWindowDimensions();
  const isMobile = width < layout.breakpointMobile;

  const active = useActiveOrg();
  const orgId = active.orgId;
  const myRole = highestRoleInOrg(me, orgId);
  const canCrudBoards = myRole === "ADMINISTRADOR" || myRole === "SUPERADMIN";
  const isSupervisor = myRole === "SUPERVISOR";
  // S3-04 (D8): datos de pago — ADMIN/SUPERADMIN editan, SUPERVISOR solo lee (como antes).
  const canSeePaymentInfo = canCrudBoards || isSupervisor;

  const period = useMemo(() => currentPeriod(), []);
  const range = useMemo(() => periodRange(period), [period]);
  const sort: BoardSort = isBoardSort(params.sort) ? params.sort : "name";

  /* ---------- Fuentes (3 en paralelo; sin /tenant ni /user/users) ---------- */
  const q = `orgId=${encodeURIComponent(orgId)}`;
  const boardsSrc = useSource<BoardItem[]>(orgId || null,
    async () => toBoardItems(await apiAuth(`/board/boards?${q}&size=200&includeArchived=true`, "GET")), "board/boards");
  const summarySrc = useSource<BillingSummary>(orgId || null,
    async () => (await apiAuth(`/billing/stats/summary?${q}&period=${period}`, "GET")) as BillingSummary, "billing/stats/summary");
  const workSrc = useSource<BoardWorkDto[]>(orgId || null,
    async () => {
      const raw: any = await apiAuth(`/board/reports?${q}&from=${range.from}&to=${range.to}`, "GET");
      return Array.isArray(raw?.byBoard) ? raw.byBoard : [];
    }, "board/reports");

  const allBoards = boardsSrc.data ?? [];
  const rows = useMemo(() => joinBoardRows(allBoards, summarySrc.data?.byBoard, workSrc.data), [allBoards, summarySrc.data, workSrc.data]);
  const activeCount = rows.filter((r) => !r.archived).length;
  const archivedCount = rows.length - activeCount;
  const tab: Tab = params.tab === "archived" && archivedCount > 0 ? "archived" : "active";

  /* ---------- Búsqueda (debounce 200 ms) ---------- */
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => { const t = setTimeout(() => setTerm(query), 200); return () => clearTimeout(t); }, [query]);

  const visible = useMemo(
    () => sortBoards(rows.filter((r) => (tab === "archived" ? r.archived : !r.archived) && matchesBoard(r, term)), sort),
    [rows, tab, term, sort]);

  /* ---------- Navegación ---------- */
  const boardParams = (b: BoardVm) => ({ boardId: b.id, orgId: b.orgId ?? orgId, boardName: b.name });
  const go = (pathname: string, p: Record<string, string>) => router.push({ pathname, params: p } as any);

  /* ---------- Menú, Dialogs y acciones ---------- */
  const [menu, setMenu] = useState<{ board: BoardVm; at?: { top: number; left: number } } | null>(null);
  const [form, setForm] = useState<{ board: BoardItem | null } | null>(null);
  const [archiving, setArchiving] = useState<BoardVm | null>(null);
  const [busy, setBusy] = useState(false);

  const menuItems = (b: BoardVm): MenuItem[] => {
    const close = (fn: () => void) => () => { setMenu(null); fn(); };
    const items: MenuItem[] = [];
    if (!b.archived) {
      const p = boardParams(b);
      items.push(
        { label: "Tareas", icon: "checkmark-done-outline", testID: `board-go-tasks-${b.id}`, onPress: close(() => go("/(company)/board-tasks", p)) },
        { label: "Cuotas y pagos", icon: "cash-outline", testID: `board-go-billing-${b.id}`, onPress: close(() => go("/(company)/board-billing", p)) },
        // S11-06: con dos reportes para el comité, "para el comité" ya no distingue: trabajo y financiero.
        { label: "Reporte de trabajo", icon: "document-text-outline", testID: `board-go-report-${b.id}`,
          onPress: close(() => go("/(company)/board-report", { ...p, from: range.from, to: range.to })) },
        { label: "Reporte financiero", icon: "stats-chart-outline", testID: `board-go-finance-report-${b.id}`,
          onPress: close(() => go("/(company)/board-finance-report", { ...p, period })) },
        { label: "Unidades", icon: "home-outline", testID: `board-go-units-${b.id}`, onPress: close(() => go("/(company)/board-units", p)) },
        { label: "Egresos", icon: "wallet-outline", testID: `board-go-expenses-${b.id}`, onPress: close(() => go("/(company)/board-expenses", p)) },
        { label: "Comunicados", icon: "megaphone-outline", testID: `board-go-announcements-${b.id}`, onPress: close(() => go("/(company)/board-announcements", p)) },
        { label: "Áreas comunes", icon: "calendar-outline", testID: `board-go-amenities-${b.id}`, onPress: close(() => go("/(company)/board-amenities", p)) },
      );
      if (canSeePaymentInfo) {
        items.push({ label: "Datos de pago", icon: "card-outline", testID: `board-go-payment-info-${b.id}`, onPress: close(() => go("/(company)/board-payment-info", p)) });
      }
    }
    if (canCrudBoards) {
      items.push({ label: "Editar", icon: "create-outline", testID: `board-edit-${b.id}`, onPress: close(() => setForm({ board: b })) });
      if (!b.archived) items.push({ label: "Archivar", icon: "archive-outline", tone: "danger", testID: `board-archive-${b.id}`, onPress: close(() => setArchiving(b)) });
      else items.push({ label: "Activar", icon: "refresh-outline", testID: `board-activate-${b.id}`, onPress: close(() => activate(b)) });
    }
    return items;
  };

  const changeStatus = (b: BoardVm, status: "ACTIVE" | "ARCHIVED") =>
    apiAuth(`/board/boards/${encodeURIComponent(b.id)}/status?status=${status}`, "PATCH");

  const confirmArchive = async () => {
    if (!archiving || busy) return;
    setBusy(true);
    try {
      await changeStatus(archiving, "ARCHIVED");
      setArchiving(null);
      toast.show("Condominio archivado");
      boardsSrc.reload();
    } catch (e: any) {
      console.warn("[Boards] falló archivar", e?.status ?? "", e?.message ?? e);
      toast.show("No pudimos archivar el condominio.", "error");
    } finally {
      setBusy(false);
    }
  };

  const activate = async (b: BoardVm) => {
    try {
      await changeStatus(b, "ACTIVE");
      toast.show("Condominio activado");
      boardsSrc.reload();
    } catch (e: any) {
      console.warn("[Boards] falló activar", e?.status ?? "", e?.message ?? e);
      toast.show("No pudimos activar el condominio.", "error");
    }
  };

  /* ---------- Celdas ---------- */
  const cellSkeleton = <Skeleton width={80} height={12} />;
  const monthName = periodMonth(period);

  const supervisorCell = (b: BoardVm) => b.supervisorName
    ? <Text numberOfLines={1} style={[type.body, { color: color.text.primary }]}>{b.supervisorName}</Text>
    : <Badge size="sm" tone="warning" icon="person-outline" label="Sin asignar" />;

  const collectionCell = (b: BoardVm) => {
    if (b.archived) return <Text style={[type.body, { color: color.text.muted }]}>—</Text>;
    if (summarySrc.loading && !summarySrc.data) return cellSkeleton;
    const pending = b.pendingPayments;
    const pct = percentOrDash(b.collectionRate);
    return (
      <CellLink testID={`board-billing-link-${b.id}`} onPress={() => go("/(company)/board-billing", boardParams(b))}
        label={`Cobranza de ${b.name}: ${b.collectionRate === null ? "sin cuotas este mes" : pct}${pending > 0 ? `, ${pending} ${pending === 1 ? "pago por revisar" : "pagos por revisar"}` : ""}`}>
        <View style={{ width: "100%", gap: 2 }}>
          {b.collectionRate === null
            ? <Text style={[type.body, { color: color.text.muted }]}>—</Text>
            : <CollectionBar value={b.collectionRate} name={b.name} />}
          {pending > 0 ? (
            <Text style={[type.caption, { color: color.text.link }]}>{`${pending} ${pending === 1 ? "pago por revisar" : "pagos por revisar"}`}</Text>
          ) : null}
        </View>
      </CellLink>
    );
  };

  const tasksCell = (b: BoardVm) => {
    if (b.archived) return <Text style={[type.body, { color: color.text.muted }]}>—</Text>;
    if (workSrc.loading && !workSrc.data) return cellSkeleton;
    const open = b.open;
    const overdue = b.overdue ?? 0;
    return (
      <CellLink testID={`board-tasks-link-${b.id}`} onPress={() => go("/(company)/board-tasks", boardParams(b))}
        label={open === null ? `Tareas de ${b.name}` : `Tareas de ${b.name}: ${open} abiertas, ${overdue} vencidas`}>
        {open === null ? <Text style={[type.body, { color: color.text.muted }]}>—</Text>
          : open === 0 && overdue === 0 ? <Text style={[type.body, { color: color.text.muted }]}>Sin pendientes</Text>
            : (
              <View style={{ gap: 2 }}>
                <Text style={[type.body, { color: color.text.link }]}>{`${open} ${open === 1 ? "abierta" : "abiertas"}`}</Text>
                {overdue > 0
                  ? <Badge size="sm" tone="error" icon="alert-circle" label={`${overdue} ${overdue === 1 ? "vencida" : "vencidas"}`} />
                  : <Text style={[type.caption, { color: color.text.muted }]}>Sin vencidas</Text>}
              </View>
            )}
      </CellLink>
    );
  };

  const anchors = useRef<Record<string, View | null>>({});
  const openMenu = (b: BoardVm) => {
    const n = menuItems(b).length;
    const node: any = anchors.current[b.id];
    if (!isMobile && node?.measureInWindow) {
      node.measureInWindow((x: number, y: number, w: number, h: number) => setMenu({ board: b, at: placeMenu({ x, y, w, h }, n) }));
    } else {
      setMenu({ board: b });
    }
  };

  /* ---------- Contenido ---------- */
  const partialFail = [summarySrc.error ? "la cobranza" : null, workSrc.error ? "las tareas" : null].filter(Boolean) as string[];
  const partialBanner = boardsSrc.data && partialFail.length > 0 ? (
    <Banner testID="boards-partial-error" tone="warning"
      message={`No pudimos cargar ${partialFail.join(" ni ")}.`}
      action={{ label: "Reintentar", onPress: () => { if (summarySrc.error) summarySrc.reload(); if (workSrc.error) workSrc.reload(); } }} />
  ) : null;

  const content = () => {
    if (boardsSrc.error) {
      return (
        <Card>
          {boardsSrc.error === "forbidden"
            ? <ErrorState testID="boards-error" message="No tienes acceso a estos condominios." description="Si necesitas verlos, pídelo al administrador de tu empresa." />
            : <ErrorState testID="boards-error" message="No pudimos cargar tus condominios." onRetry={boardsSrc.reload} />}
        </Card>
      );
    }
    if (!boardsSrc.data) return <Card padding="none"><LoadingState testID="boards-loading" variant="list" rows={5} /></Card>;
    if (rows.length === 0) {
      return (
        <Card>
          {canCrudBoards ? (
            <EmptyState testID="boards-empty" icon="business-outline" title="Aún no tienes condominios"
              description="Da de alta tu primer condominio para empezar a cobrar cuotas y dar seguimiento a las tareas."
              action={{ label: "Nuevo condominio", onPress: () => setForm({ board: null }) }} />
          ) : (
            <EmptyState testID="boards-empty" icon="business-outline" title="Aún no te asignan condominios"
              description="Cuando la administración te asigne uno, aparecerá aquí." />
          )}
        </Card>
      );
    }
    return (
      <View style={{ gap: space[4] }}>
        <View style={{ flexDirection: isMobile ? "column" : "row", gap: space[3], alignItems: isMobile ? "stretch" : "flex-end" }}>
          <View style={{ flex: isMobile ? undefined : 2, minWidth: 0 }}>
            <TextField label="Buscar condominio" testID="boards-search" value={query} onChangeText={setQuery}
              placeholder="Buscar por nombre, descripción o supervisor" autoCapitalize="none" />
          </View>
          <View style={{ flex: isMobile ? undefined : 1, minWidth: 0 }}>
            <Select label="Ordenar por" testID="boards-sort" value={sort} options={BOARD_SORTS}
              onChange={(v) => router.setParams({ sort: v } as any)} />
          </View>
        </View>
        <Tabs<Tab> value={tab} onChange={(v) => router.setParams({ tab: v } as any)}
          items={[
            { value: "active", label: "Activos", count: activeCount, testID: "boards-tab-active" },
            ...(archivedCount > 0 ? [{ value: "archived" as Tab, label: "Archivados", count: archivedCount, testID: "boards-tab-archived" }] : []),
          ]} />
        {partialBanner}
        <Card padding="none">
          {visible.length === 0 ? (
            term.trim() ? (
              <EmptyState testID="boards-empty-search" compact icon="search-outline" title={`Ningún condominio coincide con “${term.trim()}”.`}
                action={{ label: "Limpiar búsqueda", onPress: () => { setQuery(""); setTerm(""); } }} />
            ) : (
              <EmptyState compact icon="archive-outline" title="Todos tus condominios están archivados."
                description="Actívalos desde la pestaña Archivados." />
            )
          ) : (
            <DataTable testID="boards-table" accessibilityLabel="Condominios" rows={visible} rowKey={(b) => b.id}
              columns={[
                { key: "name", header: "Condominio", flex: 2.4, render: (b) => (
                  <View style={{ gap: 2, width: "100%" }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
                      <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.primary, flexShrink: 1 }]}>{b.name}</Text>
                      {b.archived ? <Badge size="sm" label="Archivado" icon="archive-outline" /> : null}
                    </View>
                    {b.description ? <Text numberOfLines={1} style={[type.caption, { color: color.text.muted }]}>{b.description}</Text> : null}
                  </View>
                ) },
                { key: "supervisor", header: "Supervisor", flex: 1.4, render: supervisorCell },
                { key: "units", header: "Unidades", flex: 0.8, align: "right", render: (b) => !b.archived && summarySrc.loading && !summarySrc.data ? cellSkeleton : (
                  <Text accessibilityLabel={b.units === null ? "Sin cuotas este mes" : `${b.units} unidades`}
                    style={[type.body, { color: b.units === null ? color.text.muted : color.text.primary, fontVariant: ["tabular-nums"] }]}>
                    {b.units === null ? "—" : String(b.units)}
                  </Text>
                ) },
                { key: "collection", header: `Cobranza de ${monthName}`, flex: 1.8, render: collectionCell },
                { key: "tasks", header: "Tareas", flex: 1.4, render: tasksCell },
                { key: "actions", header: "", flex: 0.9, align: "right", render: (b) => menuItems(b).length === 0 ? null : (
                  <View ref={(n) => { anchors.current[b.id] = n; }} collapsable={false} aria-label="Acciones">
                    <Button testID={`board-menu-${b.id}`} label="Abrir" icon="chevron-down" iconPosition="right" variant="secondary"
                      accessibilityLabel={`Abrir ${b.name}`} onPress={() => openMenu(b)} />
                  </View>
                ) },
              ]}
              mobileRow={(b) => ({
                title: b.name,
                subtitle: b.archived ? `Archivado · ${b.supervisorName || "Sin supervisor"}`
                  : `${b.supervisorName || "Sin supervisor"} · ${b.units === null ? "Sin cuotas este mes" : `${b.units} unidades`}`,
                trailing: b.archived ? undefined
                  : <Text style={[type.bodyStrong, { color: color.text.primary, fontVariant: ["tabular-nums"] }]}>{percentOrDash(b.collectionRate)}</Text>,
                trailingSub: b.archived || b.overdue === null ? undefined : b.overdue > 0 ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Ionicons name="alert-circle" size={14} color={color.feedback.error.fg} />
                    <Text style={[type.caption, { color: color.feedback.error.fg }]}>{`${b.overdue} ${b.overdue === 1 ? "vencida" : "vencidas"}`}</Text>
                  </View>
                ) : <Text style={[type.caption, { color: color.text.muted }]}>Sin vencidas</Text>,
                onPress: menuItems(b).length ? () => openMenu(b) : undefined,
              })} />
          )}
        </Card>
      </View>
    );
  };

  const n = activeCount;
  const monthYear = periodLabel(period);
  const subtitle = isSupervisor
    ? `Los condominios que supervisas · cobranza de ${monthYear}`
    : `${n} ${n === 1 ? "condominio activo" : "condominios activos"} · cobranza de ${monthYear}`;

  const createAction = canCrudBoards ? (
    isMobile
      ? <IconButton testID="boards-create-toggle" icon="add" accessibilityLabel="Nuevo condominio" onPress={() => setForm({ board: null })} />
      : <Button testID="boards-create-toggle" label="Nuevo condominio" icon="add" onPress={() => setForm({ board: null })} />
  ) : null;

  if (active.gate) return <OrgGateScreen testID="boards" title="Condominios" active={active} />;
  return (
    <Screen testID="boards">
      <Head><title>Condominios · condomina</title></Head>
      <PageHeader title="Condominios" breadcrumb={active.crumbs} subtitle={boardsSrc.data ? subtitle : undefined} actions={createAction} />
      {content()}

      <Menu visible={!!menu} onClose={() => setMenu(null)} testID="board-menu-sheet"
        items={menu ? menuItems(menu.board) : []} anchor={isMobile ? "sheet" : "top-right"} at={isMobile ? undefined : menu?.at}
        header={menu ? (
          <View style={{ gap: 2, maxWidth: MENU_WIDTH }}>
            <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.primary }]}>{menu.board.name}</Text>
            <Text numberOfLines={1} style={[type.caption, { color: color.text.muted }]}>{`Supervisor: ${menu.board.supervisorName || "Sin asignar"}`}</Text>
          </View>
        ) : undefined} />

      <BoardFormDialog visible={!!form} board={form?.board ?? null} boards={allBoards} orgId={orgId} canAssignSupervisor={canCrudBoards}
        onClose={() => setForm(null)}
        onSaved={(kind) => { setForm(null); toast.show(kind === "created" ? "Condominio creado" : "Cambios guardados"); boardsSrc.reload(); }} />

      <Dialog visible={!!archiving} destructive testID="board-archive-dialog" onClose={() => setArchiving(null)}
        title={archiving ? `¿Archivar ${archiving.name}?` : ""}
        primary={{ label: "Archivar", onPress: confirmArchive, loading: busy, testID: "board-archive-confirm" }}
        secondary={{ label: "Cancelar", onPress: () => setArchiving(null), testID: "board-archive-cancel" }}>
        Dejará de aparecer en la lista de activos, en el panel y en Reportes. Su información se conserva y puedes activarlo de nuevo cuando quieras.
      </Dialog>
    </Screen>
  );
}
