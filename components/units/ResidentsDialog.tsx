// components/units/ResidentsDialog.tsx — S10-03 (ARQ-69): "Personas con acceso" de una unidad (máx. 4, todas con los
// mismos permisos). Lista nombre y correo (GET /user/users de la org; el servidor ya acota lo que ve un supervisor) y
// permite "Quitar acceso" con confirmación (DELETE /board/units/{id}/residents/{userId}: la cuenta no se borra).
// D-6: carga con LoadingState, error con ErrorState + "Reintentar".
import React, { useEffect, useState } from "react";
import { Text, View, useWindowDimensions } from "react-native";
import { Banner, Button, Dialog, ErrorState, ListRow, LoadingState, color, layout, space, type } from "@/theme";
import { apiAuth } from "../../lib/api";
import { MAX_RESIDENTS, UnitDto, canAddResident, residentIds } from "../../lib/units";

type Person = { id: string; name: string; email: string };

export function ResidentsDialog({ unit, orgId, onClose, onAdd, onChanged }: {
  unit: UnitDto | null; orgId: string; onClose: () => void; onAdd: (u: UnitDto) => void; onChanged: (u: UnitDto) => void;
}) {
  const ids = residentIds(unit);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [removing, setRemoving] = useState<Person | null>(null);
  const [busy, setBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const key = unit ? `${unit.id}:${ids.join(",")}` : "";

  useEffect(() => {
    if (!unit) return;
    let alive = true;
    setPeople(null); setError(false);
    (async () => {
      try {
        const raw: any = await apiAuth(`/user/users?orgId=${encodeURIComponent(orgId)}&role=CONDOMINO&size=500`, "GET");
        const list: any[] = Array.isArray(raw) ? raw : raw?.content ?? [];
        const byId = new Map(list.filter((p) => p?.id).map((p) => [String(p.id), p]));
        if (alive) {
          setPeople(ids.map((id) => {
            const p = byId.get(id);
            return { id, name: String(p?.fullName ?? "").trim() || "Cuenta sin nombre", email: String(p?.email ?? "").trim() };
          }));
        }
      } catch (e: any) {
        console.warn("[ResidentsDialog] falló cargar las personas", e?.status ?? "");
        if (alive) setError(true);
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, orgId, nonce]);

  const remove = async () => {
    if (!unit || !removing || busy) return;
    setBusy(true); setRemoveError(null);
    try {
      const updated: any = await apiAuth(`/board/units/${encodeURIComponent(unit.id)}/residents/${encodeURIComponent(removing.id)}`, "DELETE");
      setRemoving(null);
      onChanged(updated?.id ? { ...unit, ...updated, id: String(updated.id) } : { ...unit, residentUserIds: ids.filter((i) => i !== removing.id) });
    } catch (e: any) {
      console.warn("[ResidentsDialog] falló quitar acceso", e?.status ?? "");
      setRemoveError(e?.status === 403 ? "No tienes permiso para hacer este cambio."
        : e?.status === 404 ? "Esa persona ya no tenía acceso. Actualizamos la lista." : "No pudimos quitar el acceso. Inténtalo de nuevo.");
      if (e?.status === 404) { setRemoving(null); onChanged({ ...unit, residentUserIds: ids.filter((i) => i !== removing.id) }); }
    } finally {
      setBusy(false);
    }
  };

  // S10-05 (S10-REV-05): en pantallas angostas, nombre y correo a todo el ancho y "Quitar acceso" debajo
  const narrow = useWindowDimensions().width < layout.breakpointMobile;
  const title = unit ? `Personas con acceso a ${unit.identifier ?? "la unidad"}` : "";
  return (
    <>
      <Dialog visible={!!unit && !removing} scrollable testID="unit-people-dialog" title={title} onClose={onClose}
        primary={unit && canAddResident(unit) ? { label: "Dar acceso", onPress: () => onAdd(unit), testID: "unit-people-add" } : undefined}
        secondary={{ label: "Cerrar", onPress: onClose, testID: "unit-people-close" }}>
        <View style={{ gap: space[3] }}>
          {removeError && !removing ? <Banner tone="info" message={removeError} testID="unit-people-error" /> : null}
          <Text style={[type.body, { color: color.text.secondary }]} testID="unit-people-count">
            {`${ids.length} de ${MAX_RESIDENTS} personas. Todas ven y hacen lo mismo en la unidad: estado de cuenta, pagos, reservaciones e incidencias.`}
          </Text>
          {error ? <ErrorState compact testID="unit-people-load-error" message="No pudimos cargar las personas." onRetry={() => setNonce((n) => n + 1)} />
            : !people ? <LoadingState testID="unit-people-loading" rows={Math.max(1, ids.length)} />
              : (
                <View>
                  {people.map((p, i) => {
                    const removeBtn = (
                      <Button testID={`unit-person-remove-${p.id}`} label="Quitar acceso" variant="secondary"
                        accessibilityLabel={`Quitar el acceso de ${p.name}`} onPress={() => { setRemoveError(null); setRemoving(p); }} />
                    );
                    return narrow ? (
                      <ListRow key={p.id} testID={`unit-person-${p.id}`} leadingIcon="person-outline" title={p.name} titleLines={2}
                        last={i === people.length - 1}
                        footer={(
                          <View style={{ gap: space[2], alignItems: "flex-start" }}>
                            <Text numberOfLines={1} ellipsizeMode="middle" style={[type.caption, { color: color.text.muted, alignSelf: "stretch" }]}>
                              {p.email || "Sin correo registrado"}
                            </Text>
                            {removeBtn}
                          </View>
                        )} />
                    ) : (
                      <ListRow key={p.id} testID={`unit-person-${p.id}`} leadingIcon="person-outline" title={p.name} subtitle={p.email || "Sin correo registrado"}
                        last={i === people.length - 1} trailing={removeBtn} />
                    );
                  })}
                </View>
              )}
          {unit && !canAddResident(unit) && unit.status !== "INACTIVE" ? (
            <Banner tone="info" testID="unit-people-full" message={`La unidad ya tiene ${MAX_RESIDENTS} personas con acceso. Quita a alguien para dar acceso a otra.`} />
          ) : null}
        </View>
      </Dialog>
      <Dialog visible={!!removing} destructive testID="unit-person-remove-dialog"
        title={`¿Quitar el acceso de ${removing?.name ?? "esta persona"}?`} onClose={() => setRemoving(null)}
        primary={{ label: "Quitar acceso", onPress: remove, loading: busy, testID: "unit-person-remove-confirm" }}
        secondary={{ label: "Cancelar", onPress: () => setRemoving(null) }}>
        <View style={{ gap: space[3] }}>
          {removeError ? <Banner tone="error" message={removeError} testID="unit-person-remove-error" /> : null}
          <Text style={[type.body, { color: color.text.secondary }]}>
            {`Ya no podrá ver ni hacer nada en ${unit?.identifier ?? "la unidad"}. Su cuenta no se borra.`}
          </Text>
        </View>
      </Dialog>
    </>
  );
}
