// components/amenities/ReservationDialog.tsx — UI-CONDOMINO CO-2 (ui-op-cond.md §3.3): reservar un área común o cambiar
// una reservación de la unidad elegida en el shell. Fecha con DateField (mínimo hoy en CDMX, máximo según la
// anticipación del área), horario como radiogroup de 44 px que sale de `availability` (los ocupados no se pueden
// elegir, tampoco con el teclado), personas y nota. Mismo contrato de antes: POST /board/amenities/{id}/reservations
// y PATCH /board/reservations/{id}.
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Banner, DateField, Dialog, ErrorState, Skeleton, TextField, color, formatDate, layout, radius, space, type, webFocus } from "@/theme";
import { todayCdmx } from "../tasks/logic";
import { apiAuth } from "../../lib/api";
import {
  type AmenityDto, type AvailabilityDto, type ReservationDto, RESERVATION_NOTE_MAX, maxBookingDate, reservationProblems,
  reservationSaveError, slotEnd,
} from "../../lib/amenities";
import type { MyUnit } from "../../lib/condomino";
import { useSource } from "../../lib/useSource";

export function ReservationDialog({ visible, amenity, unit, existing, onClose, onDone }: {
  visible: boolean; amenity: AmenityDto | null; unit: MyUnit; existing?: ReservationDto | null;
  onClose: () => void; onDone: (edited: boolean) => void;
}) {
  const today = todayCdmx();
  // CO-REV-02: hora actual en CDMX ("HH:MM") para no ofrecer horarios que ya pasaron hoy.
  const nowHHMM = new Intl.DateTimeFormat("es-MX", { timeZone: "America/Mexico_City", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
  const [date, setDate] = useState(today);
  const [startTime, setStartTime] = useState("");
  const [people, setPeople] = useState("1");
  const [note, setNote] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setDate(existing?.date ?? today); setStartTime(existing?.startTime ?? ""); setPeople(String(existing?.peopleCount ?? 1));
    setNote(existing?.note ?? ""); setAttempted(false); setSaving(false); setError(null);
  }, [visible, existing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const name = amenity?.name || "el área";
  const max = maxBookingDate(today, amenity?.advanceBookingDays);
  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today && (!max || date <= max);
  const avail = useSource<AvailabilityDto>(visible && amenity && dateOk ? `${amenity.id}:${date}:${unit.id}` : null, async () =>
    ((await apiAuth(`/board/amenities/${encodeURIComponent(amenity!.id)}/availability?date=${date}&unitId=${encodeURIComponent(unit.id)}`, "GET")) ?? {}) as AvailabilityDto,
  "disponibilidad del área");

  const sameDay = !!existing && existing.date === date;
  const slots = avail.data?.allSlots ?? [];
  // Al cambiar una reservación, su propio horario no cuenta como ocupado.
  const taken = new Set((avail.data?.takenSlots ?? []).filter((s) => !(sameDay && s === existing?.startTime)));
  // Si el horario elegido deja de existir u ocuparse en la fecha nueva, se limpia.
  useEffect(() => {
    if (startTime && avail.data && (!slots.includes(startTime) || taken.has(startTime))) setStartTime("");
  }, [avail.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const problems = reservationProblems({ date, startTime, people, note }, amenity ?? {}, today, slots);
  const blocked = !!avail.data?.blocked;
  const unitHasOne = !!avail.data?.unitAlreadyReservedToday && !sameDay;
  const perUnitLimitHit = unitHasOne && amenity?.maxReservationsPerUnitPerDay != null && amenity.maxReservationsPerUnitPerDay <= 1;
  const full = avail.data?.remaining === 0 && !sameDay;
  const unavailable = blocked || perUnitLimitHit || full;
  const invalid = Object.keys(problems).length > 0;
  const unchanged = !!existing && date === existing.date && startTime === (existing.startTime ?? "")
    && people === String(existing.peopleCount ?? 1) && note === (existing.note ?? "");
  const show = (k: keyof typeof problems) => (attempted || (k === "date" && date !== today) || (k === "people" && people !== "1") ? problems[k] : undefined);

  const submit = async () => {
    setAttempted(true);
    if (!amenity || invalid || unavailable || saving || unchanged || !avail.data) return;
    setSaving(true);
    setError(null);
    const body = { date, startTime: startTime || undefined, peopleCount: Number(people), note: note.trim() || undefined };
    try {
      if (existing) await apiAuth(`/board/reservations/${encodeURIComponent(existing.id)}`, "PATCH", body);
      else await apiAuth(`/board/amenities/${encodeURIComponent(amenity.id)}/reservations`, "POST", { unitId: unit.id, ...body });
      onDone(!!existing);
    } catch (e: any) {
      console.warn("[ReservationDialog] falló guardar", e?.status ?? "");
      setError(reservationSaveError(e?.status));
      if (e?.status === 409) avail.reload();
    } finally {
      setSaving(false);
    }
  };

  const slotsBlock = () => {
    if (!dateOk) return null;
    if (avail.error && !avail.data) return <ErrorState compact testID="co-res-slots-error" message="No pudimos ver los horarios." onRetry={avail.reload} />;
    if (!avail.data) {
      return (
        <View testID="co-res-slots-loading" style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} width={112} height={layout.minTouch} radius={radius.md} />)}
        </View>
      );
    }
    if (blocked) {
      return <Banner tone="warning" testID="co-res-blocked" message={`${name} no está disponible ese día${avail.data.blockReason ? `: ${avail.data.blockReason}` : ""}.`} />;
    }
    return (
      <View style={{ gap: space[3] }}>
        {full ? <Banner tone="warning" testID="co-res-full" message={`Ya no hay lugares para ${name} ese día. Elige otra fecha.`} /> : null}
        {unitHasOne ? <Banner tone="info" testID="co-res-unit-has-one" message={`Tu unidad ya tiene una reservación de ${name} ese día.`} /> : null}
        {slots.length ? (
          <View style={{ gap: space[2] }}>
            <Text nativeID="co-res-slots-label" style={[type.label, { color: color.text.primary }]}>
              Horario<Text style={{ color: color.feedback.error.fg }}> *</Text>
            </Text>
            <View accessibilityRole={"radiogroup" as any} aria-labelledby="co-res-slots-label" testID="co-res-slots"
              style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
              {slots.map((s) => {
                const past = date === today && s <= nowHHMM;
                const busy = taken.has(s) || past;
                const selected = startTime === s;
                const end = slotEnd(s, amenity?.slotDurationMinutes);
                const label = `${s}${end ? `–${end}` : ""}${past ? " · Ya pasó" : taken.has(s) ? " · Ocupado" : ""}`;
                return (
                  <Pressable key={s} testID={`co-res-slot-${s}`} disabled={busy} onPress={() => setStartTime(s)}
                    accessibilityRole={"radio" as any} aria-checked={selected} accessibilityState={{ checked: selected, disabled: busy }}
                    aria-disabled={busy} accessibilityLabel={label}
                    style={(st: any) => [{
                      minHeight: layout.minTouch, minWidth: 112, paddingHorizontal: space[3], borderRadius: radius.md, borderWidth: selected ? 2 : 1,
                      borderColor: selected ? color.action.primary : color.border.control, alignItems: "center", justifyContent: "center",
                      backgroundColor: busy ? color.bg.sunken : selected ? color.action.subtleBg : st.hovered ? color.bg.sunken : color.bg.surface,
                    }, webFocus(!!st.focused)]}>
                    <Text style={[type.label, { color: busy ? color.text.muted : selected ? color.action.subtleText : color.text.primary }]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {show("startTime") ? <Text accessibilityLiveRegion="polite" style={[type.caption, { color: color.feedback.error.fg }]}>{problems.startTime}</Text> : null}
          </View>
        ) : (
          <Text style={[type.caption, { color: color.text.muted }]}>Esta área se reserva por día completo.</Text>
        )}
      </View>
    );
  };

  const maxPeople = amenity?.maxPeoplePerReservation;
  const peopleHelp = useMemo(() => (maxPeople ? `De 1 a ${maxPeople} personas.` : undefined), [maxPeople]);

  return (
    <Dialog visible={visible && !!amenity} scrollable testID="co-res-form" title={existing ? "Cambiar reservación" : `Reservar ${name}`} onClose={onClose}
      primary={{ label: existing ? "Guardar cambios" : "Confirmar reservación", onPress: submit, loading: saving,
        disabled: unavailable || unchanged || (attempted && invalid) || (dateOk && !avail.data), testID: "co-res-submit" }}
      secondary={{ label: "Cancelar", onPress: onClose }}>
      <View style={{ gap: space[4] }}>
        {error ? <Banner tone="error" testID="co-res-form-error" message={error} /> : null}
        <DateField label="Fecha" required testID="co-res-date" value={date} onChange={setDate} min={today} max={max}
          errorText={show("date")} helperText={max ? `Puedes reservar hasta el ${formatDate(max)}.` : undefined} />
        {slotsBlock()}
        <TextField label="Personas" required testID="co-res-people" value={people} onChangeText={(t) => setPeople(t.replace(/\D/g, "").slice(0, 4))}
          keyboardType="number-pad" errorText={show("people")} helperText={peopleHelp} />
        <TextField label="Nota (opcional)" kind="multiline" testID="co-res-note" value={note} onChangeText={setNote} maxLength={RESERVATION_NOTE_MAX}
          errorText={problems.note} helperText={`${note.length}/${RESERVATION_NOTE_MAX}`} placeholder="Ej. Cumpleaños de mi hija" />
      </View>
    </Dialog>
  );
}
