// components/admin/useActiveOrg.tsx — UI-SUPERADMIN (ui-superadmin.md §2.2): la empresa de las pantallas `(company)`.
// No superadmin → la org de su sesión, sin cambios de comportamiento (la URL se ignora; el servidor valida el JWT).
// Superadmin → `?orgId=` (válido y no la plataforma) > la guardada > ninguna (`gate`: "Elige una empresa").
// El nombre sale de la lista de empresas en memoria, del store persistido o, por URL directa, de `GET /tenant/{id}`;
// un 404 olvida la empresa guardada y muestra "No encontramos esa empresa". Mientras no se sabe, `orgId` queda vacío
// para que la pantalla no pida nada con una empresa que quizá no existe.
import { useLocalSearchParams, useRouter } from "expo-router";
import Head from "expo-router/head";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Card, EmptyState, LoadingState, PageHeader, Screen } from "@/theme";
import { apiAuth } from "../../lib/api";
import { isSuperadmin, pickActiveOrgId, sessionOrgId } from "../../lib/activeOrg";
import { useApp } from "../../lib/store";
import { usePlatformStore } from "./platformStore";

/** Una sola petición por id aunque varios componentes (selector y pantalla) pregunten a la vez. */
const lookups = new Map<string, Promise<any>>();
function fetchTenant(id: string): Promise<any> {
  let p = lookups.get(id);
  if (!p) {
    p = apiAuth(`/tenant/${encodeURIComponent(id)}`, "GET");
    lookups.set(id, p);
    // El error lo maneja (y lo registra) quien llamó; aquí solo se libera la entrada.
    const release = () => { setTimeout(() => lookups.delete(id), 0); };
    p.then(release, release);
  }
  return p;
}

export type Crumb = { label: string; onPress?: () => void };
export type ActiveOrg = {
  orgId: string;
  orgName: string | null;
  isSuperadmin: boolean;
  /** "Empresas › {Empresa}" (solo superadmin). */
  crumbs?: Crumb[];
  /** Si existe, la pantalla lo muestra EN LUGAR de su contenido (sin empresa, cargando o no encontrada). */
  gate?: React.ReactNode;
};

export function useActiveOrg(): ActiveOrg {
  const router = useRouter();
  const { me } = useApp();
  const params = useLocalSearchParams<{ orgId?: string }>();
  const sa = isSuperadmin(me);
  const session = sessionOrgId(me);
  const stored = usePlatformStore((s) => s.orgId);
  const storedName = usePlatformStore((s) => s.orgName);
  const hydrated = usePlatformStore((s) => s.hydrated);
  const tenants = usePlatformStore((s) => s.tenants.data);
  const setActiveOrg = usePlatformStore((s) => s.setActiveOrg);
  const forget = usePlatformStore((s) => s.forgetActiveOrg);

  const candidate = sa ? pickActiveOrgId({ superadmin: true, sessionOrg: session, param: params.orgId, stored: hydrated ? stored : "" }) : "";
  const listed = candidate ? tenants?.find((t) => t.id === candidate) : undefined;
  const knownName = listed?.name ?? (candidate && candidate === stored ? storedName : "") ?? "";

  // Nombre por URL directa: GET /tenant/{id} (una vez por id).
  const [lookup, setLookup] = useState<{ id: string; state: "loading" | "ok" | "missing" | "error"; name?: string } | null>(null);
  const asked = useRef<string | null>(null);
  const needLookup = sa && hydrated && !!candidate && !knownName;
  useEffect(() => {
    if (!needLookup || asked.current === candidate) return;
    const id = candidate;
    asked.current = id;
    setLookup({ id, state: "loading" });
    fetchTenant(id)
      .then((t: any) => {
        const name = String(t?.name ?? "").trim() || "Empresa sin nombre";
        setLookup((l) => (l?.id === id ? { id, state: "ok", name } : l));
        setActiveOrg(id, name);
      })
      .catch((e: any) => {
        console.warn("[useActiveOrg] falló /tenant/{id}", e?.status ?? "");
        const missing = e?.status === 404 || e?.status === 400;
        setLookup((l) => (l?.id === id ? { id, state: missing ? "missing" : "error" } : l));
        asked.current = null;
        if (missing && usePlatformStore.getState().orgId === id) forget();
      });
  }, [needLookup, candidate, setActiveOrg, forget]);

  // La URL manda: se recuerda como empresa activa (para Condominios, Usuarios… y la próxima visita).
  useEffect(() => {
    if (sa && hydrated && candidate && knownName && candidate !== stored) setActiveOrg(candidate, knownName);
  }, [sa, hydrated, candidate, knownName, stored, setActiveOrg]);

  return useMemo<ActiveOrg>(() => {
    if (!sa) {
      const entry: any = me?.orgs?.find((o: any) => o.orgId === session);
      return { orgId: session, orgName: entry?.name && entry.name !== session ? String(entry.name) : null, isSuperadmin: false };
    }
    const goTenants = () => router.push("/admin/tenants" as any);
    const name = knownName || (lookup?.id === candidate && lookup.state === "ok" ? lookup.name ?? "" : "");
    const crumbs: Crumb[] = [{ label: "Empresas", onPress: goTenants }, ...(name ? [{ label: name }] : [])];
    const chooseGate = (title: string) => (
      <Card><EmptyState testID="sa-no-org" icon="briefcase-outline" title={title}
        description="Para ver sus condominios, usuarios y reportes, elige primero una empresa."
        action={{ label: "Ir a Empresas", onPress: goTenants }} /></Card>
    );
    if (!hydrated) return { orgId: "", orgName: null, isSuperadmin: true, crumbs, gate: <Card padding="none"><LoadingState testID="sa-org-loading" variant="list" rows={3} /></Card> };
    if (!candidate) return { orgId: "", orgName: null, isSuperadmin: true, crumbs, gate: chooseGate("Elige una empresa") };
    if (name) return { orgId: candidate, orgName: name, isSuperadmin: true, crumbs };
    if (lookup?.id === candidate && lookup.state === "missing") {
      return { orgId: "", orgName: null, isSuperadmin: true, crumbs, gate: chooseGate("No encontramos esa empresa") };
    }
    if (lookup?.id === candidate && lookup.state === "error") {
      // Sin nombre, pero la empresa puede existir: se trabaja con ella y la miga dice solo "Empresa".
      return { orgId: candidate, orgName: null, isSuperadmin: true, crumbs: [crumbs[0], { label: "Empresa" }] };
    }
    return { orgId: "", orgName: null, isSuperadmin: true, crumbs, gate: <Card padding="none"><LoadingState testID="sa-org-loading" variant="list" rows={3} /></Card> };
  }, [sa, me, session, hydrated, candidate, knownName, lookup, router]);
}

/** La pantalla mientras el superadmin no tiene empresa (o se está resolviendo): su encabezado, las migas y el `gate`. */
export function OrgGateScreen({ testID, title, active }: { testID: string; title: string; active: ActiveOrg }) {
  return (
    <Screen testID={testID}>
      <Head><title>{`${title} · condomina`}</title></Head>
      <PageHeader title={title} breadcrumb={active.crumbs} />
      {active.gate}
    </Screen>
  );
}
