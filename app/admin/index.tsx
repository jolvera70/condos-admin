// app/admin/index.tsx — UI-SUPERADMIN (ui-superadmin.md §3.1): Inicio de la plataforma. "¿Cómo va condomina hoy y qué
// empresa necesita algo?". KPIs (empresas, condominios, personas, empresas sin administrador), "Necesita atención" y
// las empresas recientes. Datos: usePlatformOverview (sin endpoints nuevos). Nunca se muestran ids, enums ni la org de
// la plataforma.
import { useRouter } from "expo-router";
import Head from "expo-router/head";
import React, { useMemo } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import {
  Banner, Button, Card, DataTable, EmptyState, ErrorState, IconButton, KpiCard, ListRow, LoadingState, PageHeader, Screen,
  StatusBadge, color, layout, space, tenantStatus, type,
} from "@/theme";
import { usePlatformOverview } from "../../components/admin/usePlatformOverview";
import { useTenantActions } from "../../components/admin/useTenantActions";
import { attentionItems, platformKpis, type TenantVm } from "../../lib/platform";

const dash = (n: number | null) => (n === null ? "—" : String(n));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function PlatformHome() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isMobile = width < layout.breakpointMobile;
  const o = usePlatformOverview();
  const actions = useTenantActions({ rows: o.rows, onUsersChanged: o.reloadUsers });
  const k = useMemo(() => platformKpis(o.rows), [o.rows]);
  const attention = useMemo(() => attentionItems(o.rows), [o.rows]);
  const recent = useMemo(() => o.rows.filter((t) => t.status !== "ARCHIVED")
    .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))).slice(0, 5), [o.rows]);

  const peopleKnown = !o.usersError;
  const boardsKnown = !o.boardsError;
  const kpis = [
    <KpiCard key="t" testID="sa-kpi-tenants" label="Empresas activas" icon="briefcase-outline" value={String(k.active)}
      caption={k.suspended ? plural(k.suspended, "suspendida", "suspendidas") : "Ninguna suspendida"}
      onPress={() => router.push("/admin/tenants" as any)} style={isMobile ? { flexBasis: "45%" } : undefined} />,
    <KpiCard key="b" testID="sa-kpi-boards" label="Condominios" icon="business-outline" loading={o.boardsLoading && k.boards === null && boardsKnown}
      value={boardsKnown ? dash(k.boards) : "—"} caption={`En ${plural(k.boardTenants, "empresa", "empresas")}`}
      style={isMobile ? { flexBasis: "45%" } : undefined} />,
    <KpiCard key="p" testID="sa-kpi-people" label="Personas con acceso" icon="people-outline" loading={o.usersLoading}
      value={peopleKnown ? dash(k.people) : "—"}
      caption={peopleKnown && k.pending !== null ? plural(k.pending, "con invitación pendiente", "con invitación pendiente") : "Administración, personal y condóminos"}
      style={isMobile ? { flexBasis: "45%" } : undefined} />,
    <KpiCard key="n" testID="sa-kpi-no-admin" label="Empresas sin administrador" icon="person-add-outline" loading={o.usersLoading}
      tone={k.noAdmin ? "warning" : "neutral"} value={peopleKnown ? dash(k.noAdmin) : "—"}
      caption={k.noAdmin ? "Invita a su administrador" : k.noAdmin === 0 ? "Todas tienen administrador" : undefined}
      onPress={k.noAdmin ? () => router.push({ pathname: "/admin/tenants", params: { filter: "no-admin" } } as any) : undefined}
      style={isMobile ? { flexBasis: "45%" } : undefined} />,
  ];

  const partial = [o.usersError ? "las personas" : null, o.boardsError ? "los condominios" : null].filter(Boolean) as string[];
  const newTenant = isMobile
    ? <IconButton testID="sa-home-new-tenant" icon="add" accessibilityLabel="Nueva empresa" onPress={actions.openCreate} />
    : <Button testID="sa-home-new-tenant" label="Nueva empresa" icon="add" onPress={actions.openCreate} />;

  const attentionRow = (a: (typeof attention)[number], i: number) => {
    const t = a.tenant;
    const last = i === attention.length - 1;
    if (a.kind === "no-admin") {
      return (
        // SA-REV-03: en móvil el botón con texto se comía el título; ahí va un IconButton con su etiqueta accesible.
        <ListRow key={`${a.kind}-${t.id}`} testID={`sa-attention-no-admin-${t.id}`} leadingIcon="person-add-outline" leadingTone="warning" last={last}
          title={`${t.name} no tiene administrador`} subtitle="Invítalo para que dé de alta sus condominios." titleLines={2}
          trailing={isMobile
            ? <IconButton testID={`sa-attention-invite-${t.id}`} icon="person-add-outline" accessibilityLabel={`Invitar administrador de ${t.name}`}
                onPress={() => actions.openInvite(t)} />
            : <Button testID={`sa-attention-invite-${t.id}`} variant="secondary" label="Invitar administrador"
                accessibilityLabel={`Invitar administrador de ${t.name}`} onPress={() => actions.openInvite(t)} />} />
      );
    }
    if (a.kind === "pending") {
      const n = t.pendingInvites ?? 0;
      return (
        <ListRow key={`${a.kind}-${t.id}`} testID={`sa-attention-pending-${t.id}`} leadingIcon="mail-outline" leadingTone="info" last={last}
          title={`${t.name} tiene ${plural(n, "invitación pendiente", "invitaciones pendientes")}`} subtitle="Ver en Usuarios"
          onPress={() => actions.enter(t, "/(company)/users", { status: "invited" })} />
      );
    }
    return (
      <ListRow key={`${a.kind}-${t.id}`} testID={`sa-attention-suspended-${t.id}`} leadingIcon="pause-circle-outline" leadingTone="warning" last={last}
        title={`${t.name} está suspendida`} subtitle="Ver en Empresas"
        onPress={() => router.push({ pathname: "/admin/tenants", params: { tab: "suspended" } } as any)} />
    );
  };

  const content = () => {
    if (o.error) return <Card><ErrorState testID="sa-home-error" message="No pudimos cargar las empresas." onRetry={o.reloadTenants} /></Card>;
    if (o.loading) return <LoadingState testID="sa-home-loading" variant="cards" rows={4} />;
    if (o.rows.length === 0) {
      return (
        <Card><EmptyState testID="sa-home-empty" icon="briefcase-outline" title="Aún no hay empresas"
          description="Da de alta la primera administradora para empezar." action={{ label: "Nueva empresa", onPress: actions.openCreate }} /></Card>
      );
    }
    return (
      <View style={{ gap: space[6] }}>
        {partial.length ? (
          <Banner testID="sa-home-partial-error" tone="warning" message={`No pudimos cargar ${partial.join(" ni ")}.`}
            action={{ label: "Reintentar", onPress: o.retryPartial }} />
        ) : null}
        <View testID="sa-kpi-row" style={{ flexDirection: "row", flexWrap: "wrap", gap: space[4] }}>{kpis}</View>
        {attention.length ? (
          <Card title="Necesita atención" padding="none" testID="sa-attention">
            <View>{attention.map(attentionRow)}</View>
          </Card>
        ) : null}
        <Card title="Empresas" padding="none" testID="sa-recent"
          action={{ label: "Ver todas", onPress: () => router.push("/admin/tenants" as any), testID: "sa-recent-all" }}>
          <DataTable<TenantVm> testID="sa-recent-table" accessibilityLabel="Empresas recientes" rows={recent} rowKey={(t) => t.id}
            onRowPress={(t) => actions.enter(t)} rowLabel={(t) => `Entrar a ${t.name}`}
            columns={[
              { key: "name", header: "Empresa", flex: 2, render: (t) => (
                <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.link }]}>{t.name}</Text>
              ) },
              { key: "boards", header: "Condominios", align: "right", render: (t) => dash(t.boards) },
              { key: "people", header: "Personas", align: "right", render: (t) => dash(t.people) },
              { key: "status", header: "Estado", render: (t) => <StatusBadge size="sm" status={t.status} map={tenantStatus} /> },
            ]}
            mobileRow={(t) => ({
              title: t.name,
              subtitle: `${t.boards === null ? "—" : plural(t.boards, "condominio", "condominios")} · ${t.people === null ? "—" : plural(t.people, "persona", "personas")}`,
              trailing: t.status === "ACTIVE" ? undefined : <StatusBadge size="sm" status={t.status} map={tenantStatus} />,
              onPress: () => actions.enter(t),
            })} />
        </Card>
      </View>
    );
  };

  return (
    <Screen testID="sa-home">
      <Head><title>Inicio · condomina</title></Head>
      <PageHeader title="Inicio" subtitle="Así va condomina hoy." actions={newTenant} />
      {content()}
      {actions.dialogs}
    </Screen>
  );
}
