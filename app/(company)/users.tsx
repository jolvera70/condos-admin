// app/(company)/users.tsx
// UI-USUARIOS (team/sprints/condominios-ui.md, Parte B): "¿quién tiene acceso a mi empresa y con qué permisos?".
// Pestañas Personal / Condóminos, búsqueda y filtros locales sobre UNA petición a /user/users; las unidades de los
// condóminos se piden solo al abrir su pestaña (una vez por visita, errores visibles). El rol y el estado salen de la
// asignación de ESTA organización (lib/people.ts). Las acciones (editar, cambiar rol, suspender, reactivar,
// desactivar) están en un menú por persona, con confirmación, y solo aparecen donde el servidor las acepta
// (canActOn = misma matriz que UserRole.canManage; nadie sobre sí mismo). La organización es la del JWT.
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import Head from "expo-router/head";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dimensions, Text, useWindowDimensions, View } from "react-native";
import {
  Badge, Banner, Button, Card, DataTable, Dialog, EmptyState, ErrorState, IconButton, LoadingState, Menu, PageHeader,
  Screen, Select, Skeleton, Tabs, TextField, color, initials, layout, radius, roleLabel, space, type, useToast,
  userStatusLabel, type FeedbackTone, type MenuItem,
} from "@/theme";
import { AccessBadge } from "../../components/people/AccessBadge";
import { EditPersonDialog } from "../../components/people/EditPersonDialog";
import { InviteDialog } from "../../components/people/InviteDialog";
import { RoleDialog } from "../../components/people/RoleDialog";
import { apiAuth } from "../../lib/api";
import { BoardItem, toBoardItems } from "../../lib/boards";
import {
  NO_UNIT, PersonDto, PersonVm, StatusFilter, UserStatus, canActOn, canReactivate, canResendInvite, filterPeople,
  isSelf, staffRoleOptions, tabCounts, toPeople, unitIndex,
} from "../../lib/people";
import { Role, highestRoleInOrg } from "../../lib/rbac";
import { useApp } from "../../lib/store";
import { useSource } from "../../lib/useSource";
import { OrgGateScreen, useActiveOrg } from "../../components/admin/useActiveOrg";

type Tab = "staff" | "condominos";
const MENU_WIDTH = 260;

const ROLE_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  SUPERADMIN: "shield-outline", ADMINISTRADOR: "shield-checkmark-outline", SUPERVISOR: "eye-outline",
  OPERATIVO: "construct-outline", CONDOMINO: "home-outline",
};
const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "active", label: "Activos" }, { value: "invited", label: "Invitación pendiente" }, { value: "suspended", label: "Suspendidos" },
  { value: "archived", label: "Desactivados" }, { value: "all", label: "Todos" },
];

const RoleBadge = ({ role }: { role: Role | null }) =>
  <Badge size="sm" label={roleLabel(role)} icon={(role && ROLE_ICON[role]) || "help-circle-outline"} />;
// S12-03: el estado incluye la invitación (pendiente / vencida) con su fecha.
const StatusBadge = ({ person, withDate = true }: { person: PersonVm; withDate?: boolean }) =>
  <AccessBadge person={person} withDate={withDate} testID={`user-status-${person.id}`} />;
const ReadOnly = () => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
    <Ionicons name="lock-closed-outline" size={14} color={color.text.muted} />
    <Text style={[type.caption, { color: color.text.muted }]}>Solo lectura</Text>
  </View>
);

function placeMenu(r: { x: number; y: number; w: number; h: number }, items: number) {
  const win = Dimensions.get("window");
  const height = items * layout.minTouch + 72;
  const below = r.y + r.h + 4;
  const top = below + height <= win.height - space[2] ? below : Math.max(space[2], r.y - height - 4);
  const left = Math.min(Math.max(space[2], r.x + r.w - MENU_WIDTH), win.width - MENU_WIDTH - space[2]);
  return { top, left };
}

/** Unidades por condominio: undefined = cargando, "error" = falló. */
type UnitsState = Record<string, any[] | "error" | undefined>;

export default function CompanyUsers() {
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ tab?: string; status?: string }>();
  const { me } = useApp();
  const { width } = useWindowDimensions();
  const isMobile = width < layout.breakpointMobile;

  const active = useActiveOrg();
  const orgId = active.orgId;
  const myRole = highestRoleInOrg(me, orgId);
  const isSupervisor = myRole === "SUPERVISOR";
  const staffOptions = useMemo(() => staffRoleOptions(me, orgId), [me, orgId]);
  const tab: Tab = params.tab === "condominos" ? "condominos" : "staff";

  /* ---------- Fuentes ---------- */
  const q = `orgId=${encodeURIComponent(orgId)}`;
  const usersSrc = useSource<PersonDto[]>(orgId || null, async () => {
    const raw: any = await apiAuth(`/user/users?${q}`, "GET");
    return Array.isArray(raw) ? raw : raw?.content ?? [];
  }, "user/users");
  const boardsSrc = useSource<BoardItem[]>(orgId || null,
    async () => toBoardItems(await apiAuth(`/board/boards?${q}&size=200`, "GET")).filter((b) => !b.archived), "board/boards");
  const boards = boardsSrc.data ?? [];

  // Unidades: solo al abrir Condóminos, una vez por visita; "Reintentar" repite solo las que fallaron.
  const [units, setUnits] = useState<UnitsState>({});
  const requested = useRef(new Set<string>());
  const loadUnits = useCallback(async (ids: string[]) => {
    ids.forEach((id) => requested.current.add(id));
    setUnits((u) => { const n = { ...u }; ids.forEach((id) => { n[id] = undefined; }); return n; });
    await Promise.all(ids.map(async (id) => {
      try {
        const raw: any = await apiAuth(`/board/boards/${encodeURIComponent(id)}/units?includeInactive=true&size=1000`, "GET");
        const list = Array.isArray(raw) ? raw : raw?.content ?? [];
        setUnits((u) => ({ ...u, [id]: list }));
      } catch (e: any) {
        console.warn("[Users] falló board units", e?.status ?? "", e?.message ?? e);
        setUnits((u) => ({ ...u, [id]: "error" }));
      }
    }));
  }, []);
  useEffect(() => {
    if (tab !== "condominos" || !boardsSrc.data) return;
    const missing = boardsSrc.data.map((b) => b.id).filter((id) => !requested.current.has(id));
    if (missing.length) loadUnits(missing);
  }, [tab, boardsSrc.data, loadUnits]);

  const failedBoards = boards.filter((b) => units[b.id] === "error");
  const unitsLoading = tab === "condominos" && (!boardsSrc.data && !boardsSrc.error || boards.some((b) => requested.current.has(b.id) && units[b.id] === undefined));
  const unitMap = useMemo(() => {
    const ok: Record<string, any[]> = {};
    for (const [k, v] of Object.entries(units)) if (Array.isArray(v)) ok[k] = v;
    return unitIndex(boards, ok);
  }, [boards, units]);

  const people = useMemo(() => toPeople(usersSrc.data ?? [], orgId, unitMap), [usersSrc.data, orgId, unitMap]);
  const counts = tabCounts(people);

  /* ---------- Filtros ---------- */
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => { const t = setTimeout(() => setTerm(query), 200); return () => clearTimeout(t); }, [query]);
  const [roleFilter, setRoleFilter] = useState("");
  const [boardFilter, setBoardFilter] = useState("");
  // SA-REV-06: «Necesita atención» del superadmin llega con ?status=invited (Invitación pendiente).
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    STATUS_OPTIONS.some((o) => o.value === params.status) ? (params.status as StatusFilter) : "active");
  const clearFilters = () => { setQuery(""); setTerm(""); setRoleFilter(""); setBoardFilter(""); setStatusFilter("active"); };
  const visible = useMemo(() => filterPeople(people, { tab, search: term, role: roleFilter, board: boardFilter, status: statusFilter }),
    [people, tab, term, roleFilter, boardFilter, statusFilter]);
  const inTab = people.filter((p) => (tab === "staff" ? p.role !== "CONDOMINO" : p.role === "CONDOMINO"));

  /* ---------- Acciones ---------- */
  const [menu, setMenu] = useState<{ person: PersonVm; at?: { top: number; left: number } } | null>(null);
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState<PersonVm | null>(null);
  const [roleOf, setRoleOf] = useState<PersonVm | null>(null);
  const [confirm, setConfirm] = useState<{ person: PersonVm; kind: "suspend" | "archive" } | null>(null);
  const [busy, setBusy] = useState(false);

  const displayName = (p: PersonVm) => p.name || p.email || "Sin nombre";
  const canAct = (p: PersonVm) => canActOn(me, orgId, { id: p.id, role: p.role });

  const menuItems = (p: PersonVm): MenuItem[] => {
    if (!canAct(p)) return [];
    const close = (fn: () => void) => () => { setMenu(null); fn(); };
    const items: MenuItem[] = [{ label: "Editar datos", icon: "create-outline", testID: `user-edit-${p.id}`, onPress: close(() => setEditing(p)) }];
    if (tab === "staff" && p.role !== "CONDOMINO" && staffOptions.length > 1) {
      items.push({ label: "Cambiar rol", icon: "swap-horizontal-outline", testID: `user-role-${p.id}`, onPress: close(() => setRoleOf(p)) });
    }
    if (p.role === "CONDOMINO" && p.unit) {
      const u = p.unit;
      items.push({ label: "Ver su unidad", icon: "home-outline", testID: `user-unit-${p.id}`,
        onPress: close(() => router.push({ pathname: "/(company)/board-units", params: { boardId: u.boardId, orgId, boardName: u.boardName } } as any)) });
    }
    // S12-03 (Diseño §2.4): reenviar solo a quien no ha aceptado su invitación.
    if (canResendInvite(me, orgId, p)) items.push({ label: "Reenviar invitación", icon: "mail-outline", testID: `user-resend-${p.id}`, onPress: close(() => resend(p)) });
    // UI-SUPERADMIN (§4, ARQ-77): el superadmin no escribe contraseñas ajenas; a quien ya activó su cuenta le manda el enlace.
    if (active.isSuperadmin && p.access === "ACTIVE" && p.status === "ACTIVE" && !isSelf(me, p.id)) {
      items.push({ label: "Enviar enlace para restablecer contraseña", icon: "key-outline", testID: `user-reset-link-${p.id}`, onPress: close(() => sendResetLink(p)) });
    }
    if (p.status === "ACTIVE") items.push({ label: "Suspender acceso", icon: "pause-circle-outline", testID: `user-suspend-${p.id}`, onPress: close(() => setConfirm({ person: p, kind: "suspend" })) });
    if (canReactivate(me, orgId, p.status)) items.push({ label: "Reactivar acceso", icon: "play-circle-outline", testID: `user-reactivate-${p.id}`, onPress: close(() => reactivate(p)) });
    if (p.status !== "ARCHIVED") items.push({ label: "Desactivar acceso", icon: "close-circle-outline", tone: "danger", testID: `user-archive-${p.id}`, onPress: close(() => setConfirm({ person: p, kind: "archive" })) });
    return items;
  };

  const setStatus = (p: PersonVm, status: UserStatus) =>
    apiAuth(`/user/users/${encodeURIComponent(p.id)}/orgs/${encodeURIComponent(orgId)}/status`, "PATCH", { status });

  const reactivate = async (p: PersonVm) => {
    try {
      await setStatus(p, "ACTIVE");
      toast.show("Acceso reactivado");
      usersSrc.reload();
    } catch (e: any) {
      console.warn("[Users] falló reactivar", e?.status ?? "", e?.message ?? e);
      toast.show("No pudimos reactivar el acceso.", "error");
    }
  };

  const [resending, setResending] = useState<string | null>(null);
  const resend = async (p: PersonVm) => {
    if (resending) return; // sin doble envío
    setResending(p.id);
    try {
      await apiAuth(`/user/users/${encodeURIComponent(p.id)}/invite`, "POST", inviteContext(p));
      toast.show(`Invitación reenviada a ${p.email}`);
      usersSrc.reload();
    } catch (e: any) {
      console.warn("[Users] falló reenviar invitación", e?.status ?? "");
      if (e?.status === 409) { toast.show(`${displayName(p)} ya activó su cuenta.`, "info"); usersSrc.reload(); }
      else if (e?.status === 429) toast.show("Ya enviamos varias invitaciones a esta persona. Espera unos minutos.", "error");
      else toast.show("No pudimos enviar el correo. Inténtalo más tarde.", "error");
    } finally {
      setResending(null);
    }
  };
  const sendResetLink = async (p: PersonVm) => {
    try {
      await apiAuth("/auth/password/forgot", "POST", { email: p.email });
      toast.show(`Si ${p.email} tiene una cuenta activa, le llegará un enlace para restablecer su contraseña.`);
    } catch (e: any) {
      console.warn("[Users] falló enviar enlace de restablecimiento", e?.status ?? "");
      toast.show(e?.status === 429 ? "Ya enviamos varios enlaces a esta persona. Espera unos minutos." : "No pudimos enviar el enlace. Inténtalo más tarde.", "error");
    }
  };
  /** Datos de presentación para el correo (el servidor los filtra; nunca deciden permisos). */
  const inviteContext = (p: PersonVm) => ({ boardName: p.unit?.boardName ?? null, unitIdentifier: p.unit?.identifier || null, orgName: orgDisplayName });
  // UI-SUPERADMIN: el nombre de la empresa activa (el superadmin no pertenece a ella; para los demás, el de su sesión).
  const orgDisplayName: string | null = active.orgName;

  const runConfirm = async () => {
    if (!confirm || busy) return;
    setBusy(true);
    const { person, kind } = confirm;
    try {
      if (kind === "suspend") await setStatus(person, "SUSPENDED");
      else await apiAuth(`/user/users/${encodeURIComponent(person.id)}`, "DELETE");
      setConfirm(null);
      toast.show(kind === "suspend" ? "Acceso suspendido" : "Acceso desactivado");
      usersSrc.reload();
    } catch (e: any) {
      console.warn("[Users] falló", kind, e?.status ?? "", e?.message ?? e);
      toast.show(e?.status === 403 ? "No tienes permiso para cambiar el acceso de esta persona."
        : kind === "suspend" ? "No pudimos suspender el acceso." : "No pudimos desactivar el acceso.", "error");
    } finally {
      setBusy(false);
    }
  };

  const anchors = useRef<Record<string, View | null>>({});
  const openMenu = (p: PersonVm) => {
    const n = menuItems(p).length;
    const node: any = anchors.current[p.id];
    if (!isMobile && node?.measureInWindow) node.measureInWindow((x: number, y: number, w: number, h: number) => setMenu({ person: p, at: placeMenu({ x, y, w, h }, n) }));
    else setMenu({ person: p });
  };

  /* ---------- Celdas ---------- */
  const nameCell = (p: PersonVm) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[3], width: "100%" }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={{ width: 32, height: 32, borderRadius: radius.pill, backgroundColor: color.action.subtleBg, alignItems: "center", justifyContent: "center" }}>
        <Text style={[type.caption, { color: color.action.primary }]}>{initials(p.name || p.email)}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
          <Text numberOfLines={1} style={[type.bodyStrong, { color: p.name ? color.text.primary : color.text.muted, flexShrink: 1 }]}>{p.name || "Sin nombre"}</Text>
          {isSelf(me, p.id) ? <Badge size="sm" label="Tú" /> : null}
        </View>
        {!!p.email && <Text numberOfLines={1} style={[type.caption, { color: color.text.muted }]}>{p.email}</Text>}
      </View>
    </View>
  );

  const boardsOf = (p: PersonVm): string => {
    if (p.role === "ADMINISTRADOR" || p.role === "SUPERADMIN") return "Todos";
    if (p.role !== "SUPERVISOR" || !boardsSrc.data) return "—";
    const names = boards.filter((b) => b.supervisorUserId === p.id).map((b) => b.name);
    if (!names.length) return "—";
    return names.length > 2 ? `${names.slice(0, 2).join(", ")} +${names.length - 2}` : names.join(", ");
  };

  const unitUnknown = failedBoards.length > 0 || !!boardsSrc.error;
  const unitCell = (p: PersonVm) => p.unit ? (p.unit.identifier || "—")
    : unitsLoading ? <Skeleton width={80} height={12} />
      : unitUnknown ? "—" : <Badge size="sm" tone="warning" icon="alert-circle-outline" label="Sin unidad" />;
  const unitText = (p: PersonVm) => p.unit ? `${p.unit.boardName} · ${p.unit.identifier || "Sin identificador"}`
    : unitsLoading ? "Cargando unidad…" : unitUnknown ? "Unidad no disponible" : "Sin unidad";

  const actionsCell = (p: PersonVm) => canAct(p) ? (
    <View ref={(n) => { anchors.current[p.id] = n; }} collapsable={false}>
      <IconButton testID={`user-menu-${p.id}`} icon="ellipsis-horizontal" accessibilityLabel={`Acciones para ${displayName(p)}`} onPress={() => openMenu(p)} />
    </View>
  ) : <ReadOnly />;

  /* ---------- Contenido ---------- */
  const filtersBar = (
    <View style={{ flexDirection: isMobile ? "column" : "row", gap: space[3], alignItems: isMobile ? "stretch" : "flex-end" }}>
      <View style={{ flex: isMobile ? undefined : 2, minWidth: 0 }}>
        <TextField label="Buscar por nombre o correo" testID="users-search" value={query} onChangeText={setQuery} autoCapitalize="none"
          placeholder="Por ejemplo: Ana o ana@empresa.com" />
      </View>
      {tab === "staff" ? (
        <View style={{ flex: isMobile ? undefined : 1, minWidth: 0 }}>
          <Select label="Rol" testID="users-role-filter" value={roleFilter} onChange={setRoleFilter}
            options={[{ value: "", label: "Todos los roles" }, { value: "ADMINISTRADOR", label: "Administradores" },
              { value: "SUPERVISOR", label: "Supervisores" }, { value: "OPERATIVO", label: "Operativos" }]} />
        </View>
      ) : boardsSrc.data ? (
        <View style={{ flex: isMobile ? undefined : 1, minWidth: 0 }}>
          <Select label="Condominio" testID="users-board-filter" value={boardFilter} onChange={setBoardFilter}
            options={[{ value: "", label: "Todos los condominios" }, ...boards.map((b) => ({ value: b.id, label: b.name })),
              { value: NO_UNIT, label: "Sin unidad asignada" }]} />
        </View>
      ) : null}
      <View style={{ flex: isMobile ? undefined : 1, minWidth: 0 }}>
        <Select label="Estado" testID="users-status-filter" value={statusFilter} onChange={(v) => setStatusFilter(v as StatusFilter)} options={STATUS_OPTIONS} />
      </View>
    </View>
  );

  const table = () => {
    if (inTab.length === 0) {
      return tab === "staff" ? (
        <EmptyState testID="users-empty" icon="people-outline" title="Aún no invitas a tu equipo"
          description="Invita a supervisores y operativos para repartir el trabajo de tus condominios."
          action={staffOptions.length ? { label: "Invitar persona", onPress: () => setInviting(true) } : undefined} />
      ) : (
        <EmptyState testID="users-empty" icon="home-outline" title="Aún no hay condóminos con acceso"
          description="Crea su acceso desde la unidad de cada condominio."
          action={{ label: "Ir a Condominios", onPress: () => router.push("/(company)/boards") }} />
      );
    }
    if (visible.length === 0) {
      return <EmptyState testID="users-empty-filter" compact icon="search-outline" title="Nadie coincide con estos filtros."
        action={{ label: "Limpiar filtros", onPress: clearFilters }} />;
    }
    const columns = tab === "staff" ? [
      { key: "name", header: "Nombre", flex: 2.2, render: nameCell },
      { key: "role", header: "Rol", flex: 1.2, render: (p: PersonVm) => <RoleBadge role={p.role} /> },
      // S12-06 (S12-REV-07): ancho para «Invitación pendiente» en una línea a 1366.
      { key: "status", header: "Estado", flex: 1.4, render: (p: PersonVm) => <StatusBadge person={p} /> },
      { key: "boards", header: "Condominios", flex: 1.3, render: (p: PersonVm) => (
        <Text numberOfLines={2} style={[type.body, { color: boardsOf(p) === "—" ? color.text.muted : color.text.primary }]}>{boardsOf(p)}</Text>
      ) },
      { key: "actions", header: "Acciones", flex: 0.9, align: "right" as const, render: actionsCell },
    ] : [
      { key: "name", header: "Nombre", flex: 2.2, render: nameCell },
      { key: "board", header: "Condominio", flex: 1.4, render: (p: PersonVm) => (
        <Text numberOfLines={1} style={[type.body, { color: p.unit ? color.text.primary : color.text.muted }]}>{p.unit?.boardName ?? "—"}</Text>
      ) },
      { key: "unit", header: "Unidad", flex: 1.1, render: unitCell },
      { key: "status", header: "Estado", flex: 1.4, render: (p: PersonVm) => <StatusBadge person={p} /> },
      { key: "actions", header: "Acciones", flex: 0.9, align: "right" as const, render: actionsCell },
    ];
    return (
      <DataTable testID="users-table" accessibilityLabel="Usuarios" rows={visible} rowKey={(p) => p.id} columns={columns}
        mobileRow={(p) => ({
          title: `${p.name || "Sin nombre"}${isSelf(me, p.id) ? " · Tú" : ""}`,
          subtitle: tab === "staff" ? `${roleLabel(p.role)}${p.email ? ` · ${p.email}` : ""}` : unitText(p),
          trailing: <StatusBadge person={p} withDate={false} />,
          trailingSub: canAct(p) ? undefined : <ReadOnly />,
          onPress: canAct(p) ? () => openMenu(p) : undefined,
        })} />
    );
  };

  const content = () => {
    if (usersSrc.error && !usersSrc.data) {
      return (
        <Card>
          {usersSrc.error === "forbidden"
            ? <ErrorState testID="users-error" message="No tienes acceso a esta sección." description="Si necesitas verla, pídelo al administrador de tu empresa." />
            : <ErrorState testID="users-error" message="No pudimos cargar los usuarios." onRetry={usersSrc.reload} />}
        </Card>
      );
    }
    if (!usersSrc.data) return <Card padding="none"><LoadingState testID="users-loading" variant="list" rows={6} /></Card>;
    return (
      <View style={{ gap: space[4] }}>
        <Tabs<Tab> value={tab} onChange={(v) => { setRoleFilter(""); setBoardFilter(""); router.setParams({ tab: v } as any); }}
          items={[
            { value: "staff", label: "Personal", count: counts.staff, testID: "users-tab-staff" },
            { value: "condominos", label: "Condóminos", count: counts.condominos, testID: "users-tab-condominos" },
          ]} />
        {tab === "condominos" ? (
          <Banner testID="users-condominos-hint" tone="info"
            message="Los accesos de condóminos se crean desde la unidad, para que queden ligados a su casa o departamento."
            action={{ label: "Ir a Condominios", onPress: () => router.push("/(company)/boards") }} />
        ) : null}
        {tab === "condominos" && failedBoards.length > 0 ? (
          <Banner testID="users-units-error" tone="warning"
            message={`No pudimos cargar las unidades de ${failedBoards.map((b) => b.name).join(", ")}.`}
            action={{ label: "Reintentar", onPress: () => loadUnits(failedBoards.map((b) => b.id)) }} />
        ) : null}
        {filtersBar}
        <Card padding="none">{table()}</Card>
      </View>
    );
  };

  const subtitle = tab === "staff"
    ? (active.isSuperadmin ? `Quién trabaja en ${active.orgName ?? "esta empresa"} y qué puede hacer en condomina.` : "Quién trabaja contigo y qué puede hacer en condomina.")
    : isSupervisor ? "Residentes de los condominios que supervisas." : "Residentes con acceso al portal, por condominio.";
  const inviteAction = tab === "staff" && staffOptions.length > 0 && usersSrc.data
    ? <Button testID="users-invite" label="Invitar persona" icon="add" onPress={() => setInviting(true)} /> : null;

  const confirmCopy = confirm?.kind === "suspend" ? {
    title: `¿Suspender el acceso de ${displayName(confirm.person)}?`,
    body: "Su sesión se cerrará y no podrá entrar hasta que reactives su acceso. Su historial se conserva.",
    cta: "Suspender", testID: "user-suspend-dialog",
  } : {
    title: confirm ? `¿Desactivar el acceso de ${displayName(confirm.person)}?` : "",
    body: "Dejará de aparecer en las listas y no podrá entrar. Su historial se conserva; para devolverle el acceso, pídelo a soporte de condomina.",
    cta: "Desactivar", testID: "user-archive-dialog",
  };

  if (active.gate) return <OrgGateScreen testID="users" title="Usuarios" active={active} />;
  return (
    <Screen testID="users">
      <Head><title>Usuarios · condomina</title></Head>
      <PageHeader title="Usuarios" breadcrumb={active.crumbs} subtitle={subtitle} actions={inviteAction} />
      {content()}

      <Menu visible={!!menu} onClose={() => setMenu(null)} testID="user-menu-sheet"
        items={menu ? menuItems(menu.person) : []} anchor={isMobile ? "sheet" : "top-right"} at={isMobile ? undefined : menu?.at}
        header={menu ? (
          <View style={{ gap: 2, maxWidth: MENU_WIDTH }}>
            <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.primary }]}>{displayName(menu.person)}</Text>
            {!!menu.person.email && <Text numberOfLines={1} style={[type.caption, { color: color.text.muted }]}>{menu.person.email}</Text>}
            <Text style={[type.caption, { color: color.text.muted }]}>{roleLabel(menu.person.role)}</Text>
          </View>
        ) : undefined} />

      <InviteDialog visible={inviting} orgId={orgId} orgName={orgDisplayName} roles={staffOptions} people={people} onClose={() => setInviting(false)}
        onInvited={(email) => { setInviting(false); toast.show(`Invitación enviada a ${email}`); usersSrc.reload(); }}
        onCreatedWithoutMail={() => usersSrc.reload()} />
      <EditPersonDialog person={editing} people={people} allowSetPassword={!active.isSuperadmin} onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); toast.show("Cambios guardados"); usersSrc.reload(); }} onPartial={() => usersSrc.reload()} />
      <RoleDialog person={roleOf ? { id: roleOf.id, name: displayName(roleOf), role: roleOf.role } : null} orgId={orgId} roles={staffOptions}
        onClose={() => setRoleOf(null)}
        onChanged={(r) => { setRoleOf(null); toast.show(`Ahora es ${roleLabel(r)}`); usersSrc.reload(); }} />
      <Dialog visible={!!confirm} destructive testID={confirmCopy.testID} title={confirmCopy.title} onClose={() => setConfirm(null)}
        primary={{ label: confirmCopy.cta, onPress: runConfirm, loading: busy, testID: `${confirmCopy.testID}-confirm` }}
        secondary={{ label: "Cancelar", onPress: () => setConfirm(null), testID: `${confirmCopy.testID}-cancel` }}>
        {confirmCopy.body}
      </Dialog>
    </Screen>
  );
}
