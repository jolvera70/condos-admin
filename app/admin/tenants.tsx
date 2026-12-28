// app/admin/tenants.tsx — UI-SUPERADMIN (ui-superadmin.md §3.2–3.7): Empresas (administradoras que usan condomina).
// Pestañas Activas / Suspendidas / Archivadas, búsqueda, orden y "Solo sin administrador" locales (0 peticiones). Un
// menú por empresa lleva a sus secciones (fija la empresa activa) y reúne invitar administrador, editar, suspender o
// reactivar y archivar o activar (useTenantActions). Datos: usePlatformOverview. Nunca se muestran ids, enums ni slugs.
import { useLocalSearchParams } from "expo-router";
import Head from "expo-router/head";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Dimensions, Pressable, Text, useWindowDimensions, View } from "react-native";
import {
  Badge, Banner, Button, Card, Checkbox, DataTable, EmptyState, ErrorState, FilterBar, IconButton, LoadingState, Menu, PageHeader,
  Screen, Select, StatusBadge, Tabs, color, formatDate, layout, space, tenantStatus, type, webFocus,
} from "@/theme";
import { usePlatformOverview } from "../../components/admin/usePlatformOverview";
import { useTenantActions } from "../../components/admin/useTenantActions";
import { TENANT_SORTS, matchesTenant, sortTenants, type TenantSort, type TenantStatus, type TenantVm } from "../../lib/platform";

type Tab = "active" | "suspended" | "archived";
const TAB_STATUS: Record<Tab, TenantStatus> = { active: "ACTIVE", suspended: "SUSPENDED", archived: "ARCHIVED" };
const MENU_WIDTH = 260;
const dash = (n: number | null) => (n === null ? "—" : String(n));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function placeMenu(r: { x: number; y: number; w: number; h: number }, items: number) {
  const win = Dimensions.get("window");
  const height = items * layout.minTouch + 64;
  const below = r.y + r.h + 4;
  const top = below + height <= win.height - space[2] ? below : Math.max(space[2], r.y - height - 4);
  const left = Math.min(Math.max(space[2], r.x + r.w - MENU_WIDTH), win.width - MENU_WIDTH - space[2]);
  return { top, left };
}

export default function Tenants() {
  const params = useLocalSearchParams<{ tab?: string; filter?: string }>();
  const { width } = useWindowDimensions();
  const isMobile = width < layout.breakpointMobile;
  const o = usePlatformOverview();
  const actions = useTenantActions({ rows: o.rows, onUsersChanged: o.reloadUsers });

  const counts = useMemo(() => ({
    active: o.rows.filter((t) => t.status === "ACTIVE").length,
    suspended: o.rows.filter((t) => t.status === "SUSPENDED").length,
    archived: o.rows.filter((t) => t.status === "ARCHIVED").length,
  }), [o.rows]);
  const [tab, setTab] = useState<Tab>(params.tab === "suspended" || params.tab === "archived" ? params.tab : "active");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<TenantSort>("name");
  const [noAdmin, setNoAdmin] = useState(params.filter === "no-admin");
  useEffect(() => { if (params.filter === "no-admin") setNoAdmin(true); }, [params.filter]);

  const visible = useMemo(() => sortTenants(o.rows.filter((t) => t.status === TAB_STATUS[tab] && matchesTenant(t, query)
    && (!noAdmin || t.admins === 0)), sort), [o.rows, tab, query, noAdmin, sort]);

  /* ---------- Menú ---------- */
  const [menu, setMenu] = useState<{ tenant: TenantVm; at?: { top: number; left: number } } | null>(null);
  const close = (fn: () => void) => () => { setMenu(null); fn(); };
  const anchors = useRef<Record<string, View | null>>({});
  const openMenu = (t: TenantVm) => {
    const n = actions.menuItems(t, close).length;
    const node: any = anchors.current[t.id];
    if (!isMobile && node?.measureInWindow) node.measureInWindow((x: number, y: number, w: number, h: number) => setMenu({ tenant: t, at: placeMenu({ x, y, w, h }, n) }));
    else setMenu({ tenant: t });
  };

  /* ---------- Celdas ---------- */
  const nameCell = (t: TenantVm) => (
    <Pressable testID={`tenant-open-${t.id}`} accessibilityRole="link" accessibilityLabel={`Entrar a ${t.name}`}
      onPress={t.status === "ARCHIVED" ? () => openMenu(t) : () => actions.enter(t)}
      style={(s: any) => [{ minHeight: layout.minTouch, justifyContent: "center", width: "100%", borderRadius: 6 }, webFocus(!!s.focused)]}>
      <Text numberOfLines={1} style={[type.label, { color: t.status === "ARCHIVED" ? color.text.primary : color.text.link }]}>{t.name}</Text>
      {t.email ? <Text numberOfLines={1} style={[type.caption, { color: color.text.muted }]}>{t.email}</Text> : null}
    </Pressable>
  );
  const adminCell = (t: TenantVm) => t.admins === null ? <Text style={[type.body, { color: color.text.muted }]}>—</Text>
    : t.admins === 0 ? <Badge testID={`tenant-no-admin-${t.id}`} size="sm" tone="warning" icon="alert-circle-outline" label="Sin administrador" />
      : <Text style={[type.body, { color: color.text.primary }]}>{plural(t.admins, "administrador", "administradores")}</Text>;
  const peopleCell = (t: TenantVm) => t.staff === null || t.residents === null ? <Text style={[type.body, { color: color.text.muted }]}>—</Text> : (
    <View style={{ gap: 2 }}>
      <Text style={[type.body, { color: color.text.primary }]}>{`${t.staff} personal · ${plural(t.residents, "condómino", "condóminos")}`}</Text>
      {t.pendingInvites ? <Text style={[type.caption, { color: color.text.muted }]}>{plural(t.pendingInvites, "invitación pendiente", "invitaciones pendientes")}</Text> : null}
    </View>
  );

  /* ---------- Contenido ---------- */
  const partial = [o.usersError ? "las personas" : null, o.boardsError ? "los condominios" : null].filter(Boolean) as string[];
  const emptyByTab: Record<Tab, React.ReactNode> = {
    active: <EmptyState testID="tenants-empty" icon="briefcase-outline" title="Aún no hay empresas"
      action={{ label: "Nueva empresa", onPress: actions.openCreate }} />,
    suspended: <EmptyState testID="tenants-empty" compact icon="pause-circle-outline" title="No hay empresas suspendidas" />,
    archived: <EmptyState testID="tenants-empty" compact icon="archive-outline" title="No hay empresas archivadas" />,
  };

  const content = () => {
    if (o.error) return <Card><ErrorState testID="tenants-error" message="No pudimos cargar las empresas." onRetry={o.reloadTenants} /></Card>;
    if (o.loading) return <Card padding="none"><LoadingState testID="tenants-loading" variant="list" rows={5} /></Card>;
    const inTab = o.rows.filter((t) => t.status === TAB_STATUS[tab]).length;
    return (
      <View style={{ gap: space[4] }}>
        <Tabs<Tab> value={tab} onChange={setTab} items={[
          { value: "active", label: "Activas", count: counts.active, testID: "tenants-tab-active" },
          ...(counts.suspended > 0 || tab === "suspended" ? [{ value: "suspended" as Tab, label: "Suspendidas", count: counts.suspended, testID: "tenants-tab-suspended" }] : []),
          { value: "archived", label: "Archivadas", count: counts.archived, testID: "tenants-tab-archived" },
        ]} />
        {partial.length ? (
          <Banner testID="tenants-partial-error" tone="warning" message={`No pudimos cargar ${partial.join(" ni ")}.`}
            action={{ label: "Reintentar", onPress: o.retryPartial }} />
        ) : null}
        <FilterBar search={{ label: "Buscar por nombre o correo", value: query, onChange: setQuery, testID: "tenants-search", placeholder: "Por ejemplo: Lerma" }}>
          <Select label="Ordenar" testID="tenants-sort" value={sort} options={TENANT_SORTS} onChange={(v) => setSort(v as TenantSort)} />
          <View style={{ justifyContent: "flex-end", minHeight: layout.minTouch }}>
            <Checkbox testID="tenants-no-admin" checked={noAdmin} onChange={setNoAdmin} label="Solo sin administrador" />
          </View>
        </FilterBar>
        <Card padding="none">
          {inTab === 0 ? emptyByTab[tab] : visible.length === 0 ? (
            <EmptyState testID="tenants-empty-search" compact icon="search-outline"
              title={query.trim() ? `Ninguna empresa coincide con “${query.trim()}”.` : "Ninguna empresa coincide con estos filtros."}
              action={{ label: query.trim() ? "Limpiar búsqueda" : "Quitar filtros", onPress: () => { setQuery(""); setNoAdmin(false); } }} />
          ) : (
            <DataTable<TenantVm> testID="tenants-table" accessibilityLabel="Empresas" rows={visible} rowKey={(t) => t.id}
              columns={[
                { key: "name", header: "Empresa", flex: 2.2, render: nameCell },
                { key: "boards", header: "Condominios", flex: 0.9, align: "right", render: (t) => dash(t.boards) },
                { key: "admins", header: "Administración", flex: 1.4, render: adminCell },
                { key: "people", header: "Personas", flex: 1.8, render: peopleCell },
                { key: "status", header: "Estado", flex: 1.1, render: (t) => <StatusBadge size="sm" status={t.status} map={tenantStatus} /> },
                { key: "created", header: "Alta", flex: 1, render: (t) => (t.createdAt ? formatDate(t.createdAt) : "—") },
                { key: "actions", header: "", flex: 0.6, align: "right", render: (t) => (
                  <View ref={(n) => { anchors.current[t.id] = n; }} collapsable={false}>
                    <IconButton testID={`tenant-menu-${t.id}`} icon="ellipsis-horizontal" accessibilityLabel={`Acciones para ${t.name}`} onPress={() => openMenu(t)} />
                  </View>
                ) },
              ]}
              mobileRow={(t) => ({
                title: t.name,
                subtitle: `${t.boards === null ? "—" : plural(t.boards, "condominio", "condominios")} · ${t.people === null ? "—" : plural(t.people, "persona", "personas")}`,
                trailing: <StatusBadge size="sm" status={t.status} map={tenantStatus} />,
                trailingSub: t.admins === 0 ? <Badge testID={`tenant-no-admin-${t.id}`} size="sm" tone="warning" label="Sin administrador" /> : undefined,
                onPress: () => openMenu(t),
              })} />
          )}
        </Card>
      </View>
    );
  };

  const createAction = isMobile
    ? <IconButton testID="tenants-create" icon="add" accessibilityLabel="Nueva empresa" onPress={actions.openCreate} />
    : <Button testID="tenants-create" label="Nueva empresa" icon="add" onPress={actions.openCreate} />;

  return (
    <Screen testID="tenants">
      <Head><title>Empresas · condomina</title></Head>
      <PageHeader title="Empresas" subtitle="Administradoras que usan condomina." actions={createAction} />
      {content()}
      <Menu visible={!!menu} onClose={() => setMenu(null)} testID="tenant-menu-sheet"
        items={menu ? actions.menuItems(menu.tenant, close) : []} anchor={isMobile ? "sheet" : "top-right"} at={isMobile ? undefined : menu?.at}
        header={menu ? (
          <View style={{ gap: 2, maxWidth: MENU_WIDTH }}>
            <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.primary }]}>{menu.tenant.name}</Text>
            {menu.tenant.email ? <Text numberOfLines={1} style={[type.caption, { color: color.text.muted }]}>{menu.tenant.email}</Text> : null}
          </View>
        ) : undefined} />
      {actions.dialogs}
    </Screen>
  );
}
