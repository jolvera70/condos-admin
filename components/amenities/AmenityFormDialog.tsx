// components/amenities/AmenityFormDialog.tsx — UI-PERSONAL V-4: crear o editar un área común en un Dialog con
// secciones (Datos, Horario, Reglas y Bloqueos). Sustituye los formularios en línea de board-amenities y de las
// reservas del operativo. Mismo contrato: POST /board/boards/{id}/amenities y PUT /board/amenities/{id}.
import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Banner, Button, DateField, Dialog, IconButton, Select, TextField, color, space, type } from "@/theme";
import { apiAuth } from "../../lib/api";
import { AmenityDto, AmenityForm, SLOT_OPTIONS, amenityPayload, amenityProblems, amenityToForm, emptyAmenityForm } from "../../lib/amenities";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <View style={{ gap: space[3] }}>
    <Text accessibilityRole="header" style={[type.h3, { color: color.text.primary }]}>{title}</Text>
    {children}
  </View>
);

export function AmenityFormDialog({ visible, editing, boardId, onClose, onSaved }: {
  visible: boolean; editing: AmenityDto | null; boardId: string; onClose: () => void; onSaved: (edited: boolean) => void;
}) {
  const [f, setF] = useState<AmenityForm>(emptyAmenityForm);
  const [showBlocks, setShowBlocks] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    const nf = editing ? amenityToForm(editing) : emptyAmenityForm();
    setF(nf); setShowBlocks(nf.blockedDates.length > 0 || !!nf.recurring);
    setAttempted(false); setTouched({}); setSaving(false); setError(null);
  }, [visible, editing]);

  const p = amenityProblems(f);
  const invalid = Object.keys(p).length > 0;
  const set = <K extends keyof AmenityForm>(k: K) => (v: AmenityForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const touch = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));
  const show = (k: keyof typeof p) => (touched[k] || attempted ? p[k] : undefined);
  const hours = !!(f.openTime.trim() && f.closeTime.trim());

  const submit = async () => {
    setAttempted(true);
    if (invalid || saving) return;
    setSaving(true);
    setError(null);
    try {
      if (editing) await apiAuth(`/board/amenities/${encodeURIComponent(editing.id)}`, "PUT", amenityPayload(f));
      else await apiAuth(`/board/boards/${encodeURIComponent(boardId)}/amenities`, "POST", amenityPayload(f));
      onSaved(!!editing);
    } catch (e: any) {
      console.warn("[AmenityFormDialog] falló guardar", e?.status ?? "");
      setError(e?.status === 403 ? "No tienes permiso para hacer este cambio."
        : e?.status === 400 ? "Revisa el horario y las reglas: el servidor no los aceptó." : "No pudimos guardar. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const intField = (k: "maxPeople" | "perUnit" | "perDay" | "advance", label: string) => (
    <TextField label={label} testID={`amenity-form-${k}`} value={f[k]} onChangeText={set(k)} onBlur={touch(k)} keyboardType="number-pad"
      errorText={show(k)} helperText="Vacío: sin límite." maxLength={4} />
  );

  return (
    <Dialog visible={visible} scrollable testID="amenity-form" title={editing ? `Editar ${editing.name ?? "área común"}` : "Nueva área común"} onClose={onClose}
      primary={{ label: editing ? "Guardar cambios" : "Crear área", onPress: submit, loading: saving, disabled: invalid && attempted, testID: "amenity-form-submit" }}
      secondary={{ label: "Cancelar", onPress: onClose }}>
      <View style={{ gap: space[6] }}>
        {error ? <Banner tone="error" message={error} testID="amenity-form-error" /> : null}
        <Section title="Datos">
          <TextField label="Nombre" required testID="amenity-form-name" value={f.name} onChangeText={set("name")} onBlur={touch("name")}
            errorText={show("name")} maxLength={60} placeholder="Ej. Alberca, Salón de fiestas" />
          <TextField label="Descripción (opcional)" kind="multiline" testID="amenity-form-description" value={f.description} onChangeText={set("description")}
            errorText={show("description")} maxLength={300} />
          <TextField label="Indicaciones para los condóminos (opcional)" testID="amenity-form-notes" value={f.notes} onChangeText={set("notes")}
            maxLength={300} placeholder="Ej. Trae tu propio candado" />
        </Section>
        <Section title="Horario">
          <View style={{ flexDirection: "row", gap: space[3] }}>
            <View style={{ flex: 1 }}>
              <TextField label="Abre" testID="amenity-form-open" value={f.openTime} onChangeText={(v) => set("openTime")(maskTime(v))} onBlur={touch("openTime")}
                errorText={show("openTime")} placeholder="08:00" keyboardType="numbers-and-punctuation" maxLength={5} />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="Cierra" testID="amenity-form-close" value={f.closeTime} onChangeText={(v) => set("closeTime")(maskTime(v))} onBlur={touch("closeTime")}
                errorText={show("closeTime")} placeholder="20:00" keyboardType="numbers-and-punctuation" maxLength={5} />
            </View>
          </View>
          {hours ? (
            <Select label="Duración de cada reservación" testID="amenity-form-slot" value={f.slot} onChange={set("slot")} options={SLOT_OPTIONS} />
          ) : <Text style={[type.caption, { color: color.text.muted }]}>Sin horario: se reserva el día completo.</Text>}
        </Section>
        <Section title="Reglas">
          {intField("maxPeople", "Máximo de personas por reservación")}
          {intField("perUnit", "Reservaciones por unidad al día")}
          {intField("perDay", "Cupo total al día")}
          {intField("advance", "Días de anticipación para reservar")}
        </Section>
        <View style={{ gap: space[3] }}>
          <Button testID="amenity-form-blocks-toggle" label={showBlocks ? "Ocultar bloqueos" : "Bloqueos (opcional)"} variant="ghost"
            icon={showBlocks ? "chevron-up" : "chevron-down"} onPress={() => setShowBlocks((x) => !x)} />
          {showBlocks ? (
            <View style={{ gap: space[4] }}>
              <Text accessibilityRole="header" style={[type.label, { color: color.text.primary }]}>Fechas bloqueadas</Text>
              {f.blockedDates.map((b, i) => (
                <View key={i} style={{ flexDirection: "row", alignItems: "flex-end", gap: space[2], flexWrap: "wrap" }}>
                  <View style={{ flex: 1, minWidth: 150 }}>
                    <DateField label={`Fecha ${i + 1}`} testID={`amenity-form-blocked-${i}`} value={b.date}
                      onChange={(v) => set("blockedDates")(f.blockedDates.map((x, j) => (j === i ? { ...x, date: v } : x)))} />
                  </View>
                  <View style={{ flex: 1, minWidth: 150 }}>
                    <TextField label="Motivo" value={b.reason} maxLength={100}
                      onChangeText={(v) => set("blockedDates")(f.blockedDates.map((x, j) => (j === i ? { ...x, reason: v } : x)))} />
                  </View>
                  <IconButton icon="trash-outline" accessibilityLabel={`Quitar fecha ${i + 1}`} onPress={() => set("blockedDates")(f.blockedDates.filter((_, j) => j !== i))} />
                </View>
              ))}
              {p.blocked && (attempted || touched.blocked) ? <Text style={[type.caption, { color: color.feedback.error.fg }]}>{p.blocked}</Text> : null}
              <Button testID="amenity-form-add-blocked" label="Agregar fecha" icon="add" variant="secondary"
                onPress={() => set("blockedDates")([...f.blockedDates, { date: "", reason: "" }])} />
              <Text accessibilityRole="header" style={[type.label, { color: color.text.primary }]}>Bloqueo que se repite</Text>
              {f.recurring ? (
                <View style={{ gap: space[3] }}>
                  <DateField label="A partir de" testID="amenity-form-recurring-from" value={f.recurring.anchorDate}
                    onChange={(v) => set("recurring")({ ...f.recurring!, anchorDate: v })} />
                  <Select label="Cada" testID="amenity-form-recurring-every" value={f.recurring.intervalWeeks}
                    onChange={(v) => set("recurring")({ ...f.recurring!, intervalWeeks: v })}
                    options={["1", "2", "3", "4"].map((n) => ({ value: n, label: n === "1" ? "1 semana" : `${n} semanas` }))} />
                  <DateField label="Hasta (opcional)" value={f.recurring.until} min={f.recurring.anchorDate || undefined}
                    onChange={(v) => set("recurring")({ ...f.recurring!, until: v })} errorText={attempted ? p.recurring : undefined} />
                  <TextField label="Motivo" value={f.recurring.reason} maxLength={100} onChangeText={(v) => set("recurring")({ ...f.recurring!, reason: v })} />
                  <Text style={[type.caption, { color: color.text.muted }]}>Ej.: mantenimiento de la alberca cada 2 semanas.</Text>
                  <Button label="Quitar bloqueo que se repite" icon="trash-outline" variant="ghost" tone="danger" onPress={() => set("recurring")(null)} />
                </View>
              ) : (
                <Button testID="amenity-form-add-recurring" label="Agregar bloqueo que se repite" icon="repeat-outline" variant="secondary"
                  onPress={() => set("recurring")({ anchorDate: "", intervalWeeks: "1", until: "", reason: "" })} />
              )}
              {f.recurringRest.length ? (
                <Text style={[type.caption, { color: color.text.muted }]}>{`Y ${f.recurringRest.length} bloqueo(s) más que se conservan sin cambios.`}</Text>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </Dialog>
  );
}

/** "0800" → "08:00"; deja escribir libremente con ":". */
function maskTime(v: string): string {
  const d = v.replace(/[^\d:]/g, "");
  if (/^\d{4}$/.test(d)) return `${d.slice(0, 2)}:${d.slice(2)}`;
  return d.slice(0, 5);
}
