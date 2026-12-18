// app/(company)/users.tsx
import { passwordProblem } from "../../lib/passwordPolicy";
import { Picker } from "@react-native-picker/picker";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActionSheetIOS,
  ActivityIndicator,
  FlatList,
  Image,
  Platform,
  Pressable,
  SafeAreaView,
  Text,
  TextInput,
  View,
  useWindowDimensions
} from "react-native";
import { apiAuth } from "../../lib/api";
import {
  Role,
  allowedRoleOptionsFor,
  canManage,
  highestRoleInOrg,
} from "../../lib/rbac";
import { useApp } from "../../lib/store";
const condosLogo = require("../../assets/images/iconCondos.png");

/* ================== Tema Condos / Lokaly ================== */
const ui = {
  bg: "#FBF1E1",
  bgSoft: "#FFFFFF",
  surface: "#FFFFFF",
  surfaceAlt: "#F5EAD8",
  card: "#FFFFFF",
  border: "rgba(21,19,31,0.10)",
  borderSoft: "rgba(21,19,31,0.06)",
  primary: "#5B4CE0",
  primarySoft: "rgba(91,76,224,0.10)",
  text: "#2B2B33",
  textMuted: "#8A8A94",
  danger: "#DC2626",
};

/* ================== Tipos ================== */
type OrgOpt = { orgId: string; name: string };
type Status = "ACTIVE" | "SUSPENDED" | "ARCHIVED";
type UserItem = {
  id: string;
  email: string;
  fullName?: string;
  roles?: string[];
  orgs?: Array<{ orgId: string; role: Role | string; status?: Status }>;
  status?: Status;
};
const STATUS_OPTS: Status[] = ["ACTIVE", "SUSPENDED"];

type StatusFilter = "ALL" | "ACTIVE" | "SUSPENDED" | "ARCHIVED";

/** Separa el personal de la empresa (staff) de los condóminos: no deben mezclarse. */
type RoleGroup = "STAFF" | "CONDOMINO";
const isStaffRole = (r: string) => r !== "CONDOMINO";

/* ================== Breakpoints ================== */
const useBreakpoints = () => {
  const { width } = useWindowDimensions();
  return {
    width,
    isPhone: width < 768,
    isTablet: width >= 768 && width < 1024,
    isDesktop: width >= 1024,
  };
};

/* ================== Select adaptativo ================== */
type Option<T extends string> = { label: string; value: T };
function Select<T extends string>({
  value,
  options,
  onChange,
  minWidth = 160,
  testID,
  disabled = false,
}: {
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  minWidth?: number;
  testID?: string;
  disabled?: boolean;
}) {
  if (Platform.OS === "web") {
    return (
      <select
        disabled={disabled}
        data-testid={testID}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value as T)}
        style={{
          minWidth,
          padding: 10,
          borderRadius: 999,
          border: `1px solid ${ui.border}` as any,
          background: disabled ? "#020617" : ui.bgSoft,
          color: disabled ? ui.textMuted : ui.text,
          cursor: disabled ? "not-allowed" : "pointer",
          fontSize: 13,
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }

  if (Platform.OS === "ios") {
    const current =
      options.find((o) => o.value === value)?.label ?? String(value);
    return (
      <Pressable
        disabled={disabled}
        onPress={() => {
          if (disabled) return;
          ActionSheetIOS.showActionSheetWithOptions(
            {
              options: [...options.map((o) => o.label), "Cancelar"],
              cancelButtonIndex: options.length,
              userInterfaceStyle: "dark",
            },
            (idx) => {
              if (idx != null && idx >= 0 && idx < options.length) {
                onChange(options[idx].value);
              }
            }
          );
        }}
        style={{
          minWidth,
          borderWidth: 1,
          borderColor: ui.border,
          borderRadius: 999,
          paddingVertical: 10,
          paddingHorizontal: 14,
          backgroundColor: disabled ? "#020617" : ui.bgSoft,
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <Text style={{ fontWeight: "600", color: ui.text }}>{current}</Text>
      </Pressable>
    );
  }

  // Android
  return (
    <View
      style={{
        minWidth,
        borderWidth: 1,
        borderColor: ui.border,
        borderRadius: 999,
        overflow: "hidden",
        backgroundColor: disabled ? "#020617" : ui.bgSoft,
        height: 44,
        justifyContent: "center",
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <Picker
        enabled={!disabled}
        selectedValue={value}
        onValueChange={(v) => onChange(v as T)}
        mode="dropdown"
        style={{ height: 44, width: "100%", color: ui.text }}
        dropdownIconColor={ui.text}
      >
        {options.map((o) => (
          <Picker.Item key={o.value} label={o.label} value={o.value} />
        ))}
      </Picker>
    </View>
  );
}

/* ================== UI helpers ================== */
function PillButton({
  label,
  onPress,
  disabled,
  tone = "primary",
  size = "md",
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: "primary" | "secondary" | "warning" | "danger";
  size?: "sm" | "md";
  style?: any;
}) {
  const palette = {
    primary: { bg: "#5B4CE0", fg: "#FFFFFF" },
    secondary: { bg: "rgba(21,19,31,0.06)", fg: ui.text },
    warning: { bg: "rgba(217,119,6,0.12)", fg: "#A16207" },
    danger: { bg: "rgba(220,38,38,0.10)", fg: "#B91C1C" },
  } as const;
  const p = palette[tone];
  const pv = size === "sm" ? 7 : 9;
  const ph = size === "sm" ? 12 : 14;
  const fs = size === "sm" ? 11 : 13;

  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          backgroundColor: p.bg,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
          borderRadius: 999,
          paddingVertical: pv,
          paddingHorizontal: ph,
        },
        style,
      ]}
    >
      <Text style={{ color: p.fg, fontWeight: "600", fontSize: fs }}>
        {label}
      </Text>
    </Pressable>
  );
}

function RoleBadge({ role }: { role: Role }) {
  const palette: Record<Role, { bg: string; fg: string }> = {
    SUPERADMIN: { bg: "rgba(220,38,38,0.12)", fg: "#B91C1C" },
    ADMINISTRADOR: { bg: "rgba(37,99,235,0.12)", fg: "#1D4ED8" },
    SUPERVISOR: { bg: "rgba(217,119,6,0.14)", fg: "#A16207" },
    OPERATIVO: { bg: "rgba(13,148,136,0.12)", fg: "#0F766E" },
    CONDOMINO: { bg: "rgba(91,76,224,0.12)", fg: "#5B4CE0" },
  };
  const { bg, fg } = palette[role] ?? { bg: ui.bgSoft, fg: ui.text };
  return (
    <View
      style={{
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: bg,
      }}
    >
      <Text style={{ color: fg, fontWeight: "700", fontSize: 11 }}>
        {role}
      </Text>
    </View>
  );
}

function StatusBadge({ status }: { status?: string }) {
  const s = (status ?? "ACTIVE").toUpperCase();
  const map = {
    ACTIVE: { bg: "rgba(22,163,74,0.14)", fg: "#15803D", label: "ACTIVO" },
    SUSPENDED: {
      bg: "rgba(107,114,128,0.14)",
      fg: "#4B5563",
      label: "SUSPENDIDO",
    },
    ARCHIVED: {
      bg: "rgba(220,38,38,0.12)",
      fg: "#B91C1C",
      label: "ARCHIVADO",
    },
  } as const;
  const { bg, fg, label } = map[s as keyof typeof map] ?? map.ACTIVE;
  return (
    <View
      style={{
        backgroundColor: bg,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
      }}
    >
      <Text style={{ color: fg, fontWeight: "700", fontSize: 11 }}>
        {label}
      </Text>
    </View>
  );
}

function Chip({ label }: { label: string }) {
  return (
    <View
      style={{
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: ui.bgSoft,
        borderWidth: 1,
        borderColor: ui.borderSoft,
      }}
    >
      <Text style={{ color: ui.textMuted, fontWeight: "600", fontSize: 11 }}>
        {label}
      </Text>
    </View>
  );
}

function MetricCard({
  label,
  value,
}: {
  label: string;
  value: number | string;
}) {
  return (
    <View
      style={{
        flex: 1,
        minWidth: 90,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: ui.border,
        backgroundColor: ui.bgSoft,
      }}
    >
      <Text
        style={{
          color: ui.textMuted,
          fontSize: 11,
          marginBottom: 4,
        }}
      >
        {label}
      </Text>
      <Text
        style={{
          color: ui.text,
          fontWeight: "800",
          fontSize: 18,
        }}
      >
        {value}
      </Text>
    </View>
  );
}

/* ================== Pantalla ================== */
export default function UsersCompany() {
  const router = useRouter();
  const { me, logout } = useApp();
  const { width, isPhone, isTablet, isDesktop } = useBreakpoints();

  const maxW = isDesktop ? 1100 : isTablet ? 880 : width;
  const gutter = isTablet || isDesktop ? 16 : 10;
  const numColumns = isTablet || isDesktop ? 2 : 1;

  const [orgs, setOrgs] = useState<OrgOpt[]>([]);
  const [orgId, setOrgId] = useState("");
  const [users, setUsers] = useState<UserItem[]>([]);
  const [msg, setMsg] = useState("");

  // Colonias (boards) del org, y a qué colonia/unidad pertenece cada condómino
  // (residentUserId -> unidad). Los condóminos de colonias distintas no deben
  // listarse juntos.
  const NO_BOARD = "__sin_colonia__";
  const [boards, setBoards] = useState<{ id: string; name: string }[]>([]);
  const [boardFilter, setBoardFilter] = useState<string>("");
  const [unitByUserId, setUnitByUserId] = useState<
    Record<string, { boardId: string; boardName: string; identifier: string }>
  >({});
  const [loading, setLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [roleGroup, setRoleGroup] = useState<RoleGroup>("STAFF");

  /* ------- cargar tenants ------- */
  async function fetchTenantsByIds(ids: string[]) {
    if (!ids.length) return [];
    try {
      const res = await apiAuth(
        `/tenant/lookup?ids=${encodeURIComponent(ids.join(","))}`,
        "GET"
      );
      const list = Array.isArray(res) ? res : res?.content ?? [];
      return list.map((t: any) => ({
        orgId: String(t.id ?? t.orgId),
        name: String(t.name ?? t.slug ?? t.id),
      })) as OrgOpt[];
    } catch {
      return [];
    }
  }

  const loadOrgs = async () => {
    setMsg("");
    if (!me) return;

    const isSA =
      (Array.isArray(me.roles) && me.roles.includes("SUPERADMIN")) ||
      (Array.isArray(me.orgs) &&
        me.orgs.some((o: any) => o.role === "SUPERADMIN"));

    try {
      if (isSA) {
        const raw = await apiAuth("/tenant?page=0&size=1000", "GET");
        const list = Array.isArray(raw) ? raw : raw?.content ?? [];
        const arr: OrgOpt[] = list.map((t: any) => ({
          orgId: String(t.orgId ?? t.id),
          name: String(t.name ?? t.slug ?? t.orgId ?? t.id),
        }));
        setOrgs(arr);
        if (!orgId && arr.length) setOrgId(arr[0].orgId);
      } else {
        const ids = (me?.orgs ?? []).map((o: any) => String(o.orgId));
        const enriched = await fetchTenantsByIds(ids);
        setOrgs(enriched);
        if (!orgId && enriched.length) setOrgId(enriched[0].orgId);
      }
    } catch (e: any) {
      setMsg(e.message ?? String(e));
    }
  };
  useEffect(() => {
    loadOrgs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  /* ------- cargar usuarios ------- */
  const loadUsers = async () => {
    if (!orgId) return;
    setMsg("");
    setLoading(true);
    try {
      const list: UserItem[] = await apiAuth(
        `/user/users?orgId=${encodeURIComponent(orgId)}`,
        "GET"
      );
      setUsers(Array.isArray(list) ? list : []);
    } catch (e: any) {
      setMsg(e.message ?? String(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    loadUsers();
  }, [orgId]);

  /* ------- cargar colonias (boards) y a qué unidad pertenece cada condómino ------- */
  const loadBoardsAndUnits = async () => {
    if (!orgId) {
      setBoards([]);
      setUnitByUserId({});
      return;
    }
    try {
      const rawBoards = await apiAuth(
        `/board/boards?page=0&size=1000&orgId=${encodeURIComponent(orgId)}`,
        "GET"
      );
      const boardList: { id: string; name: string }[] = (
        Array.isArray(rawBoards) ? rawBoards : rawBoards?.content ?? []
      ).map((b: any) => ({ id: String(b.id), name: String(b.name ?? b.id) }));
      setBoards(boardList);

      const perBoardUnits = await Promise.all(
        boardList.map((b) =>
          apiAuth(
            `/board/boards/${b.id}/units?includeInactive=true&size=1000`,
            "GET"
          )
            .then((raw) => (Array.isArray(raw) ? raw : raw?.content ?? []))
            .catch(() => [])
        )
      );

      const map: Record<
        string,
        { boardId: string; boardName: string; identifier: string }
      > = {};
      boardList.forEach((b, i) => {
        for (const u of perBoardUnits[i] ?? []) {
          if (u.residentUserId) {
            map[String(u.residentUserId)] = {
              boardId: b.id,
              boardName: b.name,
              identifier: String(u.identifier ?? ""),
            };
          }
        }
      });
      setUnitByUserId(map);
    } catch {
      setBoards([]);
      setUnitByUserId({});
    }
  };
  useEffect(() => {
    setBoardFilter("");
    loadBoardsAndUnits();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  // Nunca mostrar condóminos de "todas las colonias" mezclados: en cuanto se
  // conocen las colonias del org, se deja seleccionada la primera.
  useEffect(() => {
    if (roleGroup !== "CONDOMINO") return;
    const stillValid =
      boardFilter === NO_BOARD || boards.some((b) => b.id === boardFilter);
    if (!stillValid) setBoardFilter(boards[0]?.id ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roleGroup, boards]);

  /* ------- helpers rol/estado ------- */
  const myRoleInOrg = useMemo<Role>(
    () => highestRoleInOrg(me, orgId),
    [me, orgId]
  );
  const createRoleOptions = useMemo<Role[]>(() => {
    const allowed = allowedRoleOptionsFor(me, orgId);
    return roleGroup === "CONDOMINO"
      ? allowed.filter((r) => r === "CONDOMINO")
      : allowed.filter(isStaffRole);
  }, [me, orgId, roleGroup]);
  // S1-15 (decisión a): SUPERVISOR también da de alta y gestiona OPERATIVOS/CONDÓMINOS.
  // Crear: quien tenga algún rol asignable. Editar/archivar/rol/estado: por fila,
  // con la misma matriz que el backend (lib/rbac.canManage).
  const canManageUsers = allowedRoleOptionsFor(me, orgId).length > 0;
  const canManageRow = (u: UserItem): boolean =>
    canManage(me, orgId, roleForOrg(u, orgId));
  const roleForOrg = (u: UserItem, org: string): Role => {
    const found = u.orgs?.find((o) => o.orgId === org)?.role;
    const r = (Array.isArray(u.roles) && u.roles.length
      ? u.roles[0]
      : found) as string | undefined;
    if (
      r === "SUPERADMIN" ||
      r === "ADMINISTRADOR" ||
      r === "SUPERVISOR" ||
      r === "OPERATIVO" ||
      r === "CONDOMINO"
    )
      return r as Role;
    return "OPERATIVO";
  };
  const statusForOrg = (u: UserItem, org: string): Status =>
    (u.orgs?.find((o) => o.orgId === org)?.status as Status) ?? "ACTIVE";

  /* ------- crear usuario ------- */
  const [newUser, setNewUser] = useState<{
    fullName: string;
    email: string;
    password: string;
    role: Role;
  }>({
    fullName: "",
    email: "",
    password: "",
    role: "OPERATIVO",
  });
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    if (createRoleOptions.length && !createRoleOptions.includes(newUser.role)) {
      setNewUser((u) => ({ ...u, role: createRoleOptions[0] }));
    }
  }, [createRoleOptions]);

  const createUser = async () => {
    try {
      // S3-17 (D9): validación en el cliente; si se deja vacía, el sistema genera una segura.
      if (newUser.password) {
        const problem = passwordProblem(newUser.password, newUser.email);
        if (problem) throw new Error(problem);
      }
      const body = {
        fullName: newUser.fullName,
        email: newUser.email.trim().toLowerCase(),
        orgId,
        role: newUser.role,
        status: "ACTIVE" as Status,
        provisionAccount: true,
        tempPassword: newUser.password,
      };
      await apiAuth("/user/users", "POST", body);
      setNewUser({
        fullName: "",
        email: "",
        password: "",
        role: createRoleOptions[0] ?? "OPERATIVO",
      });
      await loadUsers();
      setShowCreate(false);
      setMsg("Usuario creado ✅");
    } catch (e: any) {
      setMsg(e.message ?? String(e));
    }
  };

  /* ------- edición ------- */
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    fullName: string;
    email: string;
    password?: string;
  }>({
    fullName: "",
    email: "",
    password: "",
  });

  const startEdit = (u: UserItem) => {
    setEditingId(u.id);
    setEditForm({
      fullName: u.fullName ?? "",
      email: u.email ?? "",
      password: "",
    });
  };
  const cancelEdit = () => {
    setEditingId(null);
    setEditForm({ fullName: "", email: "", password: "" });
  };

  const saveEdit = async () => {
    if (!editingId) return;
    try {
      const oldUser = users.find((u) => u.id === editingId);
      const oldEmail = (oldUser?.email ?? "").toLowerCase();

      const newFullName = editForm.fullName.trim();
      const newEmail = editForm.email.trim().toLowerCase();
      const newPassword = editForm.password?.trim();
      // S3-17 (D9): validar ANTES de tocar el perfil, para no dejar cambios a medias.
      if (newPassword) { const pp = passwordProblem(newPassword, newEmail || oldEmail); if (pp) throw new Error(pp); }

      // 1) Actualizar perfil en user-api
      await apiAuth(`/user/users/${editingId}`, "PUT", {
        fullName: newFullName,
        email: newEmail,
      });

      // 2) Email en auth-api si cambió
      if (newEmail && newEmail !== oldEmail) {
        await apiAuth(`/auth/users/${editingId}/email`, "PATCH", {
          newEmail,
        });
      }

      // 3) Password en auth-api si viene nuevo (S3-17: política D9 antes de enviar)
      if (newPassword) {
        const problem = passwordProblem(newPassword, newEmail || oldEmail);
        if (problem) throw new Error(problem);
      }
      if (newPassword) {
        await apiAuth(`/auth/users/${editingId}/password`, "PATCH", {
          newPassword,
        });
      }

      await loadUsers();
      cancelEdit();
      setMsg("Usuario actualizado ✅");
    } catch (e: any) {
      setMsg(e.message ?? String(e));
    }
  };

  /* ------- cambios rol/estado ------- */
  const changeStatus = async (u: UserItem, newStatus: Status) => {
    try {
      await apiAuth(
        `/user/users/${u.id}/orgs/${orgId}/status`,
        "PATCH",
        { status: newStatus }
      );
      await loadUsers();
      setMsg("Status actualizado ✅");
    } catch (e: any) {
      setMsg(e.message ?? String(e));
    }
  };
  const changeRole = async (u: UserItem, newRole: Role) => {
    try {
      await apiAuth(
        `/user/users/${u.id}/orgs/${orgId}/role`,
        "PATCH",
        { role: newRole }
      );
      await loadUsers();
      setMsg("Rol actualizado ✅");
    } catch (e: any) {
      setMsg(e.message ?? String(e));
    }
  };
  const softDelete = async (u: UserItem) => {
    try {
      await apiAuth(`/user/users/${u.id}`, "DELETE");
      await loadUsers();
      setMsg("Usuario archivado ✅");
    } catch (e: any) {
      setMsg(e.message ?? String(e));
    }
  };

  const currentBoardLabel =
    boardFilter === NO_BOARD
      ? "Sin colonia asignada"
      : boards.find((b) => b.id === boardFilter)?.name;

  /* ------- separación personal vs condóminos, y por colonia ------- */
  // El personal (SUPERADMIN/ADMINISTRADOR/SUPERVISOR/OPERATIVO) y los
  // condóminos son audiencias distintas: nunca deben listarse juntos. Y los
  // condóminos, además, pertenecen a una colonia (board) específica: tampoco
  // deben mezclarse entre colonias.
  const usersInGroup = useMemo(
    () =>
      users.filter((u) => {
        const role = roleForOrg(u, orgId);
        if (roleGroup !== "CONDOMINO") return isStaffRole(role);
        if (role !== "CONDOMINO") return false;
        if (!boardFilter) return true;
        const unit = unitByUserId[u.id];
        return boardFilter === NO_BOARD ? !unit : unit?.boardId === boardFilter;
      }),
    [users, orgId, roleGroup, boardFilter, unitByUserId]
  );

  /* ------- métricas y filtros en memoria (del grupo activo) ------- */
  const totalUsers = usersInGroup.length;
  const activeCount = usersInGroup.filter(
    (u) => statusForOrg(u, orgId) === "ACTIVE"
  ).length;
  const suspendedCount = usersInGroup.filter(
    (u) => statusForOrg(u, orgId) === "SUSPENDED"
  ).length;

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();
    return usersInGroup.filter((u) => {
      const status = statusForOrg(u, orgId);

      if (statusFilter !== "ALL" && status !== statusFilter) {
        return false;
      }

      if (!term) return true;

      const name = (u.fullName ?? "").toLowerCase();
      const email = (u.email ?? "").toLowerCase();

      return (
        name.includes(term) ||
        email.includes(term)
      );
    });
  }, [usersInGroup, orgId, search, statusFilter]);

  /* ------- estilos ------- */
  const cardBase = {
    borderWidth: 1,
    borderColor: ui.border,
    borderRadius: 16,
    backgroundColor: ui.card,
    padding: 14,
    ...(Platform.OS === "web"
      ? {
          boxShadow: "0 4px 14px rgba(21,19,31,0.06)",
        }
      : {
          shadowColor: "#000",
          shadowOpacity: 0.35,
          shadowRadius: 12,
          elevation: 4,
        }),
  } as const;

  const input = {
    borderWidth: 1,
    borderColor: ui.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === "android" ? 8 : 11,
    minHeight: 44,
    fontSize: 14,
    backgroundColor: ui.bgSoft,
    color: ui.text,
  } as const;

  /* ------- grid ------- */
  const cardWidth = useMemo(() => {
    if (numColumns === 1) return maxW - 32;
    const totalGutters = gutter * (numColumns - 1);
    return (maxW - 32 - totalGutters) / numColumns;
  }, [maxW, numColumns, gutter]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: ui.bg }}>
      <View style={{ flex: 1, alignItems: "center", backgroundColor: ui.bg }}>
        <View style={{ width: maxW, flex: 1 }}>

          {/* Lista */}
          <FlatList
            data={filteredUsers}
            keyExtractor={(u) => u.id}
            numColumns={numColumns}
            columnWrapperStyle={numColumns > 1 ? { gap: gutter } : undefined}
            contentContainerStyle={{
              padding: 16,
              paddingBottom: 80,
              gap: 12,
              backgroundColor: ui.bg,
            }}
            refreshing={loading}
            onRefresh={loadUsers}
            ListHeaderComponent={
              <View style={{ gap: 12 }}>
              {/* Sub header con métricas y filtros */}
              <View
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  borderBottomWidth: 1,
                  borderColor: ui.border,
                  backgroundColor: ui.bgSoft,
                  gap: 10,
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <View>
                    <Text
                      style={{
                        fontSize: 18,
                        fontWeight: "800",
                        color: ui.text,
                      }}
                    >
                      {roleGroup === "CONDOMINO" ? "Condóminos" : "Usuarios de la empresa"}
                    </Text>
                    <Text style={{ fontSize: 12, color: ui.textMuted }}>
                      {roleGroup === "CONDOMINO"
                        ? "Cuentas de acceso de los residentes/propietarios de una unidad."
                        : "Administra accesos y permisos del personal (administradores, supervisores y operativos)."}
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                    <Select
                      value={orgId as any}
                      onChange={(v) => setOrgId(String(v))}
                      options={orgs.map((t) => ({
                        label: t.name,
                        value: t.orgId as any,
                      }))}
                      minWidth={200}
                      testID="org-select"
                    />
                  </View>
                </View>

                {/* Personal vs Condóminos: audiencias distintas, nunca mezcladas */}
                <View
                  style={{
                    flexDirection: "row",
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: ui.border,
                    overflow: "hidden",
                    alignSelf: "flex-start",
                  }}
                >
                  {(
                    [
                      { key: "STAFF" as RoleGroup, label: "Personal (empresa)" },
                      { key: "CONDOMINO" as RoleGroup, label: "Condóminos" },
                    ]
                  ).map(({ key, label }) => {
                    const isActive = roleGroup === key;
                    return (
                      <Pressable
                        key={key}
                        onPress={() => {
                          setRoleGroup(key);
                          setStatusFilter("ALL");
                          setSearch("");
                          setShowCreate(false);
                        }}
                        style={({ pressed }) => ({
                          paddingVertical: 9,
                          paddingHorizontal: 16,
                          backgroundColor: isActive ? ui.primary : ui.bgSoft,
                          opacity: pressed ? 0.85 : 1,
                        })}
                      >
                        <Text
                          style={{
                            color: isActive ? "#FFFFFF" : ui.textMuted,
                            fontSize: 12,
                            fontWeight: "700",
                          }}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {/* Colonia: los condóminos siempre se ven de una colonia a la vez, nunca mezclados */}
                {roleGroup === "CONDOMINO" && (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={{ fontSize: 12, color: ui.textMuted, fontWeight: "600" }}>
                      Colonia:
                    </Text>
                    {boards.length === 0 ? (
                      <Text style={{ fontSize: 12, color: ui.textMuted }}>
                        Esta empresa todavía no tiene colonias registradas.
                      </Text>
                    ) : (
                      <Select
                        value={boardFilter || boards[0]?.id || ""}
                        onChange={(v) => setBoardFilter(v)}
                        options={[
                          ...boards.map((b) => ({ label: b.name, value: b.id })),
                          { label: "Sin colonia asignada", value: NO_BOARD },
                        ]}
                        minWidth={200}
                      />
                    )}
                  </View>
                )}

                {/* Métricas */}
                <View
                  style={{
                    flexDirection: "row",
                    gap: 10,
                    flexWrap: "wrap",
                  }}
                >
                  <MetricCard label="Total usuarios" value={totalUsers} />
                  <MetricCard label="Activos" value={activeCount} />
                  <MetricCard label="Suspendidos" value={suspendedCount} />
                </View>

                {/* Buscador + filtro de estado + crear */}
                <View
                  style={{
                    flexDirection: isPhone ? "column" : "row",
                    gap: 10,
                    alignItems: "center",
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <TextInput
                      placeholder="Buscar por nombre o email..."
                      placeholderTextColor={ui.textMuted}
                      value={search}
                      onChangeText={setSearch}
                      style={input}
                    />
                  </View>

                  <View
                    style={{
                      flexDirection: "row",
                      gap: 8,
                      alignItems: "center",
                      flexWrap: "wrap",
                    }}
                  >
                    {/* Segmented control de estado */}
                    <View
                      style={{
                        flexDirection: "row",
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: ui.border,
                        overflow: "hidden",
                      }}
                    >
                      {(["ALL", "ACTIVE", "SUSPENDED"] as StatusFilter[]).map(
                        (key) => {
                          const isActive = statusFilter === key;
                          const labels: Record<StatusFilter, string> = {
                            ALL: "Todos",
                            ACTIVE: "Activos",
                            SUSPENDED: "Suspendidos",
                            ARCHIVED: "Archivados",
                          };
                          return (
                            <Pressable
                              key={key}
                              onPress={() => setStatusFilter(key)}
                              style={({ pressed }) => ({
                                paddingVertical: 7,
                                paddingHorizontal: 12,
                                backgroundColor: isActive
                                  ? ui.primarySoft
                                  : ui.bgSoft,
                                opacity: pressed ? 0.8 : 1,
                              })}
                            >
                              <Text
                                style={{
                                  color: isActive ? ui.primary : ui.textMuted,
                                  fontSize: 11,
                                  fontWeight: "700",
                                }}
                              >
                                {labels[key]}
                              </Text>
                            </Pressable>
                          );
                        }
                      )}
                    </View>

                    {canManageUsers && (
                      <PillButton
                        label={showCreate ? "Ocultar" : "Crear usuario"}
                        tone={showCreate ? "secondary" : "primary"}
                        size="sm"
                        onPress={() => setShowCreate((v) => !v)}
                      />
                    )}
                  </View>
                </View>
              </View>
                {!!msg && (
                  <View
                    style={{
                      padding: 10,
                      borderRadius: 12,
                      backgroundColor: msg.includes("✅")
                        ? "rgba(37,99,235,0.16)"
                        : "rgba(248,113,113,0.12)",
                      borderWidth: 1,
                      borderColor: msg.includes("✅")
                        ? "#2563EB"
                        : "#F87171",
                    }}
                  >
                    <Text
                      style={{
                        color: msg.includes("✅") ? "#1D4ED8" : "#B91C1C",
                      }}
                    >
                      {msg}
                    </Text>
                  </View>
                )}

                {/* Crear usuario */}
                {showCreate && (
                  <View style={[cardBase, { gap: 10 }]}>
                    <Text
                      style={{
                        fontWeight: "800",
                        fontSize: 16,
                        color: ui.text,
                      }}
                    >
                      {roleGroup === "CONDOMINO" ? "Crear condómino" : "Crear nuevo usuario"}
                    </Text>
                    {roleGroup === "CONDOMINO" && (
                      <Text style={{ color: ui.textMuted, fontSize: 11 }}>
                        Recomendado: crea el acceso del condómino directamente
                        desde Condominios → Unidades, ahí queda enlazado a su
                        casa/depto. Aquí solo se crea la cuenta, sin unidad
                        asignada.
                      </Text>
                    )}
                    <TextInput
                      placeholder="Nombre"
                      placeholderTextColor={ui.textMuted}
                      value={newUser.fullName}
                      onChangeText={(v) =>
                        setNewUser((u) => ({ ...u, fullName: v }))
                      }
                      style={input}
                    />
                    <TextInput
                      placeholder="Email"
                      placeholderTextColor={ui.textMuted}
                      value={newUser.email}
                      onChangeText={(v) =>
                        setNewUser((u) => ({ ...u, email: v }))
                      }
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      style={input}
                    />
                    <TextInput
                      placeholder="Password temporal"
                      placeholderTextColor={ui.textMuted}
                      value={newUser.password}
                      onChangeText={(v) =>
                        setNewUser((u) => ({ ...u, password: v }))
                      }
                      secureTextEntry
                      style={input}
                    />
                    <Select
                      value={newUser.role}
                      onChange={(v) =>
                        setNewUser((u) => ({ ...u, role: v }))
                      }
                      options={createRoleOptions.map((r) => ({
                        label: r,
                        value: r,
                      }))}
                      minWidth={200}
                    />
                    <PillButton
                      label="Crear usuario"
                      onPress={createUser}
                      disabled={
                        !orgId ||
                        !newUser.email ||
                        !newUser.password ||
                        !newUser.fullName
                      }
                    />
                  </View>
                )}

                {/* Encabezado listado */}
                <View
                  style={[
                    cardBase,
                    {
                      padding: 12,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                    },
                  ]}
                >
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={{ fontWeight: "800", color: ui.text }}>
                      {roleGroup === "CONDOMINO" ? "Condóminos de" : "Personal de"}{" "}
                      {orgs.find((o) => o.orgId === orgId)?.name ||
                        orgId ||
                        "..."}
                      {roleGroup === "CONDOMINO" && currentBoardLabel
                        ? ` · ${currentBoardLabel}`
                        : ""}
                    </Text>
                    <Text
                      style={{
                        color: ui.textMuted,
                        fontSize: 11,
                        marginTop: 2,
                      }}
                      numberOfLines={1}
                    >
                      {filteredUsers.length} resultado
                      {filteredUsers.length === 1 ? "" : "s"}
                      {search.trim()
                        ? ` para "${search.trim()}"`
                        : ""}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: "row",
                      gap: 8,
                      alignItems: "center",
                    }}
                  >
                    {loading && <ActivityIndicator color={ui.primary} />}
                    <Chip label={`Mi rol: ${myRoleInOrg}`} />
                  </View>
                </View>
              </View>
            }
            ListEmptyComponent={
              !loading && (
                <View
                  style={{
                    alignItems: "center",
                    paddingVertical: 40,
                    gap: 8,
                  }}
                >
                  <Text
                    style={{
                      color: ui.text,
                      fontSize: 15,
                      fontWeight: "700",
                    }}
                  >
                    No se encontraron usuarios
                  </Text>
                  <Text
                    style={{
                      color: ui.textMuted,
                      fontSize: 12,
                      textAlign: "center",
                      maxWidth: 260,
                    }}
                  >
                    Ajusta el filtro de estado, limpia el buscador o crea
                    un nuevo usuario.
                  </Text>
                </View>
              )
            }
            renderItem={({ item: u }) => {
              const isEditing = editingId === u.id;
              const role = roleForOrg(u, orgId);
              const status = statusForOrg(u, orgId);

              return (
                <View style={[cardBase, { width: cardWidth }]}>
                  {!isEditing ? (
                    <>
                      <View
                        style={{
                          gap: 2,
                          marginBottom: 8,
                        }}
                      >
                        <Text
                          style={{
                            fontWeight: "800",
                            fontSize: 15,
                            color: ui.text,
                          }}
                          numberOfLines={1}
                        >
                          {u.fullName || u.email}
                        </Text>
                        <Text
                          style={{ color: ui.textMuted, fontSize: 12 }}
                          numberOfLines={1}
                        >
                          {u.email}
                        </Text>
                        {roleGroup === "CONDOMINO" && (
                          <Text
                            style={{ color: ui.primary, fontSize: 11, fontWeight: "600" }}
                            numberOfLines={1}
                          >
                            {unitByUserId[u.id]
                              ? `${unitByUserId[u.id].boardName} · ${unitByUserId[u.id].identifier}`
                              : "Sin unidad asignada"}
                          </Text>
                        )}
                      </View>

                      <View
                        style={{
                          flexDirection: "row",
                          gap: 8,
                          alignItems: "center",
                          marginBottom: 8,
                        }}
                      >
                        <RoleBadge role={role} />
                        <StatusBadge status={status} />
                      </View>

                      {/* Rol */}
                      <View
                        style={{
                          flexDirection: "row",
                          gap: 8,
                          alignItems: "center",
                          marginBottom: 6,
                        }}
                      >
                        <Text
                          style={{
                            fontWeight: "600",
                            color: ui.text,
                            fontSize: 12,
                          }}
                        >
                          Rol:
                        </Text>
                        <Select
                          value={role}
                          onChange={(v) => changeRole(u, v as Role)}
                          options={createRoleOptions.map((r) => ({
                            label: r,
                            value: r,
                          }))}
                          minWidth={200}
                          disabled={!canManageRow(u)}
                        />
                      </View>

                      {/* Status */}
                      {status !== "ARCHIVED" && (
                        <View
                          style={{
                            flexDirection: "row",
                            gap: 8,
                            alignItems: "center",
                            marginBottom: 10,
                          }}
                        >
                          <Text
                            style={{
                              fontWeight: "600",
                              color: ui.text,
                              fontSize: 12,
                            }}
                          >
                            Status:
                          </Text>
                          <Select
                            value={status}
                            onChange={(v) => changeStatus(u, v as Status)}
                            options={STATUS_OPTS.map((s) => ({
                              label: s,
                              value: s,
                            }))}
                            minWidth={200}
                            disabled={!canManageRow(u)}
                          />
                        </View>
                      )}

                      {canManageRow(u) && (
                        <View
                          style={{
                            flexDirection: "row",
                            gap: 8,
                            justifyContent: "flex-start",
                            flexWrap: "wrap",
                          }}
                        >
                          <PillButton
                            label="Editar"
                            tone="secondary"
                            size="sm"
                            onPress={() => startEdit(u)}
                          />
                          <PillButton
                            label="Archivar"
                            tone="danger"
                            size="sm"
                            onPress={() => softDelete(u)}
                          />
                        </View>
                      )}
                    </>
                  ) : (
                    <>
                      <Text
                        style={{
                          fontWeight: "800",
                          color: ui.text,
                          marginBottom: 8,
                        }}
                      >
                        Editar usuario
                      </Text>
                      <TextInput
                        placeholder="Nombre"
                        placeholderTextColor={ui.textMuted}
                        value={editForm.fullName}
                        onChangeText={(v) =>
                          setEditForm((f) => ({ ...f, fullName: v }))
                        }
                        style={[input, { marginBottom: 6 }]}
                      />
                      <TextInput
                        placeholder="Email"
                        placeholderTextColor={ui.textMuted}
                        value={editForm.email}
                        onChangeText={(v) =>
                          setEditForm((f) => ({ ...f, email: v }))
                        }
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="email-address"
                        style={[input, { marginBottom: 6 }]}
                      />
                      <TextInput
                        placeholder="Password (opcional)"
                        placeholderTextColor={ui.textMuted}
                        value={editForm.password}
                        onChangeText={(v) =>
                          setEditForm((f) => ({ ...f, password: v }))
                        }
                        secureTextEntry
                        style={[input, { marginBottom: 10 }]}
                      />
                      <View
                        style={{
                          flexDirection: "row",
                          gap: 8,
                          justifyContent: "flex-start",
                        }}
                      >
                        <PillButton
                          label="Guardar"
                          size="sm"
                          onPress={saveEdit}
                        />
                        <PillButton
                          label="Cancelar"
                          tone="secondary"
                          size="sm"
                          onPress={cancelEdit}
                        />
                      </View>
                    </>
                  )}
                </View>
              );
            }}
            ListFooterComponent={<View style={{ height: 40 }} />}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}