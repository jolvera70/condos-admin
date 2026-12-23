// components/units/UnitsView.tsx — UI-PERSONAL V-1 (ui-op-cond.md): unidades de un condominio, una sola vista con
// `mode`. Una carga con includeInactive y pestañas Activas / Dadas de baja en el cliente; baja con confirmación y sin
// volver a pedir la lista. Operativo: agregar y dar de baja / reactivar (OC-7). Admin: además editar y dar acceso.
// S10-03 (ARQ-69): hasta 4 personas por unidad — columna "Acceso" ("Sin acceso" / "n de 4") con "Dar acceso" visible
// cuando hay lugar, "Personas con acceso" (lista y "Quitar acceso") y, al agregar una unidad, el paso siguiente
// "¿Quieres darle acceso al condómino ahora?".
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Text, View } from "react-native";
import {
  Badge, Button, Card, DataTable, Dialog, EmptyState, ErrorState, FilterBar, LoadingState, PageHeader, StatusBadge, Tabs,
  color, space, type, unitStatus, useToast, type MenuItem,
} from "@/theme";
import { ResidentAccessDialog } from "./ResidentAccessDialog";
import { ResidentsDialog } from "./ResidentsDialog";
import { UnitFormDialog } from "./UnitFormDialog";
import { BoardForbidden } from "../boards/useBoardScope";
import { ActionsButton, RowMenu, useRowMenu } from "../boards/RowMenu";
import type { ViewHeader } from "../boards/ScopedScreen";
import { apiAuth } from "../../lib/api";
import { permsFor, type StaffMode } from "../../lib/staffPermissions";
import { UnitDto, accessLabel, activeCountText, canAddResident, matchesUnit, residentIds, sortUnits } from "../../lib/units";
import { useSource } from "../../lib/useSource";

type Tab = "active" | "inactive";

export function UnitsView({ orgId, boardId, boardName, mode, header }: {
  orgId: string; boardId: string; boardName: string; mode: StaffMode; header: ViewHeader;
}) {
  const perms = permsFor(mode);
  const toast = useToast();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();

  const src = useSource<UnitDto[]>(boardId ? `units:${boardId}` : null, async () => {
    const raw: any = await apiAuth(`/board/boards/${encodeURIComponent(boardId)}/units?includeInactive=true&size=500`, "GET");
    return (Array.isArray(raw) ? raw : raw?.content ?? []).map((u: any) => ({ ...u, id: String(u.id) }));
  }, "units");
  const [local, setLocal] = useState<Record<string, string>>({});
  const [localRes, setLocalRes] = useState<Record<string, string[]>>({}); // S10-03: personas tras quitar acceso, sin esperar la recarga
  React.useEffect(() => { setLocal({}); setLocalRes({}); }, [src.data]);
  const all = useMemo(() => sortUnits((src.data ?? []).map((u) => {
    let v = local[u.id] ? { ...u, status: local[u.id] } : u;
    if (localRes[u.id]) v = { ...v, residentUserIds: localRes[u.id] };
    return v;
  })), [src.data, local, localRes]);
  const active = all.filter((u) => u.status !== "INACTIVE");
  const inactive = all.filter((u) => u.status === "INACTIVE");
  const tab: Tab = params.tab === "inactive" && inactive.length > 0 ? "inactive" : "active";

  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  React.useEffect(() => { const t = setTimeout(() => setTerm(query), 200); return () => clearTimeout(t); }, [query]);
  const rows = (tab === "inactive" ? inactive : active).filter((u) => matchesUnit(u, term));

  const [form, setForm] = useState<{ editing: UnitDto | null } | null>(null);
  const [access, setAccess] = useState<UnitDto | null>(null);
  const [peopleId, setPeopleId] = useState<string | null>(null);
  const peopleUnit = peopleId ? all.find((u) => u.id === peopleId) ?? null : null;
  const [justCreated, setJustCreated] = useState<UnitDto | null>(null);
  const [deactivating, setDeactivating] = useState<UnitDto | null>(null);
  const [busy, setBusy] = useState(false);
  const menu = useRowMenu<UnitDto>();

  const setStatus = async (u: UnitDto, status: "ACTIVE" | "INACTIVE") => {
    setBusy(true);
    try {
      await apiAuth(`/board/units/${encodeURIComponent(u.id)}/status`, "PATCH", { status });
      setLocal((l) => ({ ...l, [u.id]: status }));
      setDeactivating(null);
      toast.show(status === "ACTIVE" ? "Unidad reactivada" : "Unidad dada de baja");
    } catch (e: any) {
      console.warn("[UnitsView] falló cambiar estado", e?.status ?? "");
      toast.show(e?.status === 403 ? "No tienes permiso para hacer este cambio." : "No pudimos cambiar la unidad. Inténtalo de nuevo.", "error");
    } finally {
      setBusy(false);
    }
  };

  const menuItems = (u: UnitDto): MenuItem[] => {
    const items: MenuItem[] = [];
    if (perms.editUnit) items.push({ label: "Editar", icon: "create-outline", testID: `unit-edit-${u.id}`, onPress: () => setForm({ editing: u }) });
    if (perms.residentAccess && canAddResident(u)) {
      items.push({ label: "Dar acceso", icon: "key-outline", testID: `unit-access-${u.id}`, onPress: () => setAccess(u) });
    }
    if (perms.residentAccess && residentIds(u).length > 0) {
      items.push({ label: "Personas con acceso", icon: "people-outline", testID: `unit-people-${u.id}`, onPress: () => setPeopleId(u.id) });
    }
    if (perms.unitStatus) {
      items.push(u.status === "INACTIVE"
        ? { label: "Reactivar", icon: "refresh-outline", testID: `unit-activate-${u.id}`, onPress: () => setStatus(u, "ACTIVE") }
        : { label: "Dar de baja", icon: "remove-circle-outline", tone: "danger", testID: `unit-deactivate-${u.id}`, onPress: () => setDeactivating(u) });
    }
    return items;
  };
  const accessCell = (u: UnitDto) => {
    const n = residentIds(u).length;
    const name = u.identifier || "la unidad";
    return (
      <View style={{ flexDirection: "row", gap: space[1], flexWrap: "wrap", alignItems: "center" }}>
        {n === 0 ? <Badge size="sm" icon="person-outline" label="Sin acceso" testID={`unit-access-count-${u.id}`} />
          : perms.residentAccess ? (
            <Button testID={`unit-access-count-${u.id}`} label={accessLabel(u)} icon="key-outline" variant="ghost"
              accessibilityLabel={`${accessLabel(u)} personas con acceso a ${name}. Ver personas`} onPress={() => setPeopleId(u.id)} />
          ) : <Badge size="sm" tone="success" icon="key-outline" label={accessLabel(u)} testID={`unit-access-count-${u.id}`} />}
        {mode === "admin" && n > 0 && u.committeeMember ? <Badge size="sm" tone="info" icon="shield-checkmark-outline" label="Comité" /> : null}
        {perms.residentAccess && canAddResident(u) ? (
          <Button testID={`unit-access-btn-${u.id}`} label="Dar acceso" variant="secondary"
            accessibilityLabel={`Dar acceso a ${name}`} onPress={() => setAccess(u)} />
        ) : null}
      </View>
    );
  };

  const actionCell = (u: UnitDto) => {
    if (mode === "admin") return <ActionsButton menu={menu} rowKey={u.id} item={u} count={menuItems(u).length} label={u.identifier ?? "unidad"} testID={`unit-menu-${u.id}`} />;
    return u.status === "INACTIVE"
      ? <Button testID={`unit-activate-${u.id}`} label="Reactivar" variant="secondary" accessibilityLabel={`Reactivar ${u.identifier}`} onPress={() => setStatus(u, "ACTIVE")} />
      : <Button testID={`unit-deactivate-${u.id}`} label="Dar de baja" variant="secondary" accessibilityLabel={`Dar de baja ${u.identifier}`} onPress={() => setDeactivating(u)} />;
  };

  const body = () => {
    if (src.error === "forbidden" && mode === "admin") return <BoardForbidden />;
    if (src.error && !src.data) return <Card><ErrorState testID="units-error" message="No pudimos cargar las unidades." onRetry={src.reload} /></Card>;
    if (!src.data) return <Card padding="none"><LoadingState testID="units-loading" rows={6} /></Card>;
    if (all.length === 0) {
      return (
        <Card>
          <EmptyState testID="units-empty" icon="home-outline" title="Este condominio aún no tiene unidades"
            description="Agrega las casas o departamentos para registrar pagos y reservaciones."
            action={perms.createUnit ? { label: "Agregar unidad", onPress: () => setForm({ editing: null }) } : undefined} />
        </Card>
      );
    }
    return (
      <View style={{ gap: space[4] }}>
        <FilterBar search={{ value: query, onChange: setQuery, label: "Buscar unidad", placeholder: "Buscar por unidad o propietario", testID: "units-search" }} />
        <Tabs<Tab> value={tab} onChange={(v) => router.setParams({ tab: v } as any)} items={[
          { value: "active", label: "Activas", count: active.length, testID: "units-tab-active" },
          ...(inactive.length ? [{ value: "inactive" as Tab, label: "Dadas de baja", count: inactive.length, testID: "units-tab-inactive" }] : []),
        ]} />
        <Card padding="none">
          {rows.length === 0 ? (
            <EmptyState testID="units-empty-filter" compact icon="search-outline" title={`Nada coincide con “${query.trim()}”.`}
              action={{ label: "Limpiar búsqueda", onPress: () => setQuery("") }} />
          ) : (
            <DataTable testID="units-table" accessibilityLabel="Unidades" rows={rows} rowKey={(u) => u.id}
              columns={[
                { key: "unit", header: "Unidad", flex: 1.2, render: (u) => <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.primary }]}>{u.identifier || "Sin identificador"}</Text> },
                { key: "owner", header: "Propietario", flex: 1.6, render: (u) => <Text numberOfLines={1} style={[type.body, { color: u.ownerName ? color.text.primary : color.text.muted }]}>{u.ownerName || "Sin registrar"}</Text> },
                { key: "access", header: "Acceso", flex: 2.2, render: accessCell },
                { key: "status", header: "Estado", flex: 1.1, render: (u) => <StatusBadge status={u.status} map={unitStatus} size="sm" testID={`unit-status-${u.id}`} /> },
                { key: "action", header: "Acción", flex: 1.2, align: "right", render: actionCell },
              ]}
              mobileRow={(u) => ({
                title: u.identifier || "Sin identificador",
                subtitle: u.ownerName || "Sin propietario",
                trailing: <StatusBadge status={u.status} map={unitStatus} size="sm" />,
                // S10-05 (S10-REV-04): en móvil también se ven "n de 4" (abre "Personas con acceso") y "Dar acceso"
                actions: accessCell(u),
                onPress: menuItems(u).length ? () => menu.open(u.id, u, menuItems(u).length) : undefined,
              })} />
          )}
        </Card>
      </View>
    );
  };

  return (
    <>
      <PageHeader title="Unidades" subtitle={src.data ? activeCountText(active.length, boardName) : `Casas y departamentos de ${boardName}.`}
        breadcrumb={header.breadcrumb}
        actions={<>{header.actionsLeft}{perms.createUnit ? <Button testID="units-create" label="Agregar unidad" icon="add" onPress={() => setForm({ editing: null })} /> : null}</>} />
      {body()}
      <RowMenu menu={menu} testID="unit-menu" items={menuItems} title={(u) => u.identifier || "Unidad"} subtitle={(u) => u.ownerName || "Sin propietario"} />
      <UnitFormDialog visible={!!form} editing={form?.editing ?? null} boardId={boardId} all={all} mode={mode} onClose={() => setForm(null)}
        onSaved={(edited, created) => {
          setForm(null); src.reload();
          if (!edited && created && perms.residentAccess) setJustCreated(created); // S10-03: paso siguiente
          else toast.show(edited ? "Cambios guardados" : "Unidad agregada");
        }} />
      {perms.residentAccess ? (
        <>
          <Dialog visible={!!justCreated} testID="unit-created-dialog" title="Unidad agregada" onClose={() => setJustCreated(null)}
            primary={{ label: "Dar acceso", onPress: () => { const u = justCreated; setJustCreated(null); if (u) setAccess(u); }, testID: "unit-created-access" }}
            secondary={{ label: "Ahora no", onPress: () => setJustCreated(null), testID: "unit-created-later" }}>
            {`¿Quieres darle acceso al condómino de ${justCreated?.identifier ?? "la unidad"} ahora? También puedes hacerlo después con «Dar acceso».`}
          </Dialog>
          <ResidentAccessDialog unit={access} orgId={orgId} boardName={boardName} onClose={() => setAccess(null)}
            onDone={(warning, email) => {
              setAccess(null);
              // S12-03: éxito → "Invitación enviada a {correo}"; si falló el correo (o el comité), aviso.
              toast.show(warning ?? `Invitación enviada a ${email ?? "la persona"}`, warning ? "warning" : undefined); src.reload();
            }} />
          <ResidentsDialog unit={access ? null : peopleUnit} orgId={orgId} boardName={boardName} onClose={() => setPeopleId(null)}
            onAdd={(u) => setAccess(u)}
            onChanged={(u) => { setLocalRes((m) => ({ ...m, [u.id]: residentIds(u) })); toast.show("Acceso retirado"); src.reload(); }} />
        </>
      ) : null}
      <Dialog visible={!!deactivating} destructive testID="unit-deactivate-dialog" title={`¿Dar de baja ${deactivating?.identifier ?? "la unidad"}?`}
        onClose={() => setDeactivating(null)}
        primary={{ label: "Dar de baja", onPress: () => deactivating && setStatus(deactivating, "INACTIVE"), loading: busy, testID: "unit-deactivate-confirm" }}
        secondary={{ label: "Cancelar", onPress: () => setDeactivating(null) }}>
        Dejará de aparecer entre las unidades activas. Puedes reactivarla cuando quieras.
      </Dialog>
    </>
  );
}
