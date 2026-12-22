/**
 * Select y DateField (S7, §D7.3; ya estaban en el catálogo §2.6). Mismo aspecto que `TextField`: label arriba,
 * control de 44 px con borde `border.control`, foco índigo y mensaje de ayuda/error en caption.
 * Web: `<select>` y `<input type="date">` nativos del navegador (accesibles y con teclado). Nativo: lista en un
 * Modal (Select) y campo con formato AAAA-MM-DD (DateField).
 */
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Modal, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { color, fontFamily, layout, radius, space, type } from "../tokens";
import { webFocus } from "./Button";
import { TextField } from "./TextField";

export type SelectOption = { value: string; label: string };

function FieldFrame({ id, label, required, helperText, errorText, children }: {
  id: string; label: string; required?: boolean; helperText?: string; errorText?: string; children: React.ReactNode;
}) {
  return (
    <View style={{ gap: space[1] + 2 }}>
      <Text nativeID={`${id}-label`} style={[type.label, { color: color.text.primary }]}>
        {label}
        {required ? <Text style={{ color: color.feedback.error.fg }}> *</Text> : null}
      </Text>
      {children}
      {errorText ? (
        <View style={{ flexDirection: "row", gap: space[1], alignItems: "center" }} accessibilityLiveRegion="polite">
          <Ionicons name="alert-circle" size={14} color={color.feedback.error.fg} />
          <Text style={[type.caption, { color: color.feedback.error.fg }]}>{errorText}</Text>
        </View>
      ) : helperText ? <Text style={[type.caption, { color: color.text.muted }]}>{helperText}</Text> : null}
    </View>
  );
}

/** Estilo del control nativo del navegador, igual al de TextField. */
function webControlStyle(focused: boolean, error: boolean): React.CSSProperties {
  return {
    height: layout.controlHeight, width: "100%", boxSizing: "border-box", borderRadius: radius.md,
    border: `${focused || error ? 2 : 1}px solid ${error ? color.feedback.error.solid : focused ? color.border.focus : color.border.control}`,
    backgroundColor: color.bg.surface, color: color.text.primary, padding: `0 ${space[3]}px`,
    fontSize: type.body.fontSize, fontFamily: fontFamily.regular, outline: "none",
  };
}

export function Select({ label, value, options, onChange, placeholder = "Selecciona una opción", helperText, errorText, required, testID }: {
  label: string; value: string; options: SelectOption[]; onChange: (v: string) => void; placeholder?: string;
  helperText?: string; errorText?: string; required?: boolean; testID?: string;
}) {
  const id = `sel-${label.replace(/\W+/g, "-")}`;
  const [focused, setFocused] = useState(false);
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);

  if (Platform.OS === "web") {
    return (
      <FieldFrame id={id} label={label} required={required} helperText={helperText} errorText={errorText}>
        <select id={id} data-testid={testID} aria-labelledby={`${id}-label`} aria-invalid={!!errorText} value={value}
          onChange={(e) => onChange(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          style={webControlStyle(focused, !!errorText)}>
          {!current && value === "" && !options.some((o) => o.value === "") ? <option value="" disabled>{placeholder}</option> : null}
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </FieldFrame>
    );
  }

  return (
    <FieldFrame id={id} label={label} required={required} helperText={helperText} errorText={errorText}>
      <Pressable testID={testID} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${label}: ${current?.label ?? placeholder}`}
        style={(s: any) => [{
          minHeight: layout.controlHeight, borderRadius: radius.md, borderWidth: errorText ? 2 : 1,
          borderColor: errorText ? color.feedback.error.solid : color.border.control, backgroundColor: color.bg.surface,
          paddingHorizontal: space[3], flexDirection: "row", alignItems: "center", justifyContent: "space-between",
        }, webFocus(!!s.focused)]}>
        <Text style={[type.body, { color: current ? color.text.primary : color.text.placeholder }]}>{current?.label ?? placeholder}</Text>
        <Ionicons name="chevron-down" size={18} color={color.text.muted} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: color.bg.overlay, justifyContent: "flex-end" }} onPress={() => setOpen(false)}
          accessibilityRole="button" accessibilityLabel="Cerrar lista">
          <View accessibilityRole={"menu" as any} style={{ backgroundColor: color.bg.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingVertical: space[3], maxHeight: "70%" }}>
            <Text style={[type.h3, { color: color.text.primary, paddingHorizontal: space[4], paddingBottom: space[2] }]}>{label}</Text>
            <ScrollView>
              {options.map((o) => (
                <Pressable key={o.value} onPress={() => { onChange(o.value); setOpen(false); }} accessibilityRole={"menuitem" as any}
                  accessibilityState={{ selected: o.value === value }}
                  style={{ minHeight: layout.minTouch, paddingHorizontal: space[4], flexDirection: "row", alignItems: "center", justifyContent: "space-between",
                    backgroundColor: o.value === value ? color.action.subtleBg : "transparent" }}>
                  <Text style={[type.body, { color: color.text.primary }]}>{o.label}</Text>
                  {o.value === value ? <Ionicons name="checkmark" size={18} color={color.action.primary} /> : null}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </FieldFrame>
  );
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** true si "AAAA-MM-DD" es una fecha real del calendario. */
export function isValidDateOnly(v: string): boolean {
  if (!DATE_RE.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function DateField({ label, value, onChange, min, max, helperText, errorText, required, testID }: {
  label: string; value: string; onChange: (v: string) => void; min?: string; max?: string;
  helperText?: string; errorText?: string; required?: boolean; testID?: string;
}) {
  const id = `date-${label.replace(/\W+/g, "-")}`;
  const [focused, setFocused] = useState(false);
  if (Platform.OS === "web") {
    return (
      <FieldFrame id={id} label={label} required={required} helperText={helperText} errorText={errorText}>
        <input id={id} type="date" data-testid={testID} aria-labelledby={`${id}-label`} aria-invalid={!!errorText} value={value} min={min} max={max}
          onChange={(e) => onChange(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          style={webControlStyle(focused, !!errorText)} />
      </FieldFrame>
    );
  }
  const invalid = value !== "" && !isValidDateOnly(value);
  return (
    <TextField label={label} value={value} onChangeText={(t) => onChange(t.replace(/[^\d-]/g, "").slice(0, 10))}
      placeholder="AAAA-MM-DD" keyboardType="numbers-and-punctuation" testID={testID} required={required}
      errorText={errorText ?? (invalid ? "Escribe una fecha válida (AAAA-MM-DD)." : undefined)} helperText={helperText} />
  );
}

/**
 * UI-PERSONAL (ui-op-cond.md §3.1): barra de filtros. ≥ 768 px: búsqueda a lo ancho y filtros a la derecha; más angosto,
 * todo apilado a ancho completo. La búsqueda lleva ícono y un botón "Limpiar búsqueda" cuando hay texto.
 */
export function FilterBar({ search, children, testID }: {
  search?: { value: string; onChange: (v: string) => void; label: string; placeholder?: string; testID?: string };
  children?: React.ReactNode; testID?: string;
}) {
  const { width } = useWindowDimensions();
  const mobile = width < layout.breakpointMobile;
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View testID={testID} style={{ flexDirection: mobile ? "column" : "row", gap: space[3], alignItems: mobile ? "stretch" : "flex-end", flexWrap: mobile ? "nowrap" : "wrap" }}>
      {search ? (
        <View style={{ flex: mobile ? undefined : 2, minWidth: mobile ? undefined : 240, flexDirection: "row", alignItems: "flex-end", gap: space[2] }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <TextField label={search.label} testID={search.testID} value={search.value} onChangeText={search.onChange}
              placeholder={search.placeholder} autoCapitalize="none" accessibilityRole={"search" as any} />
          </View>
          {search.value ? (
            <Pressable onPress={() => search.onChange("")} accessibilityRole="button" accessibilityLabel="Limpiar búsqueda"
              testID={search.testID ? `${search.testID}-clear` : undefined}
              style={(s: any) => [{ width: layout.minTouch, height: layout.minTouch, alignItems: "center", justifyContent: "center", borderRadius: radius.md }, webFocus(!!s.focused)]}>
              <Ionicons name="close-circle-outline" size={20} color={color.text.muted} />
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {items.map((c, i) => <View key={i} style={{ flex: mobile ? undefined : 1, minWidth: mobile ? undefined : 180 }}>{c}</View>)}
    </View>
  );
}

/**
 * UI-PERSONAL: casilla accesible (role checkbox, 44 px, foco visible). `label` en body; `description` opcional en caption.
 * `children` permite una fila rica (p. ej. un cargo con su saldo a la derecha).
 */
export function Checkbox({ checked, onChange, label, description, disabled, testID, children }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean; testID?: string;
  children?: React.ReactNode;
}) {
  return (
    <Pressable testID={testID} onPress={() => !disabled && onChange(!checked)} disabled={disabled}
      accessibilityRole="checkbox" accessibilityState={{ checked, disabled: !!disabled }} aria-checked={checked} accessibilityLabel={label}
      style={(s: any) => [{ minHeight: layout.minTouch, flexDirection: "row", alignItems: "center", gap: space[3], paddingVertical: space[1], borderRadius: radius.md }, webFocus(!!s.focused)]}>
      <View style={{ width: 22, height: 22, borderRadius: radius.sm, borderWidth: 2, alignItems: "center", justifyContent: "center",
        borderColor: checked ? color.action.primary : color.border.control, backgroundColor: checked ? color.action.primary : color.bg.surface }}>
        {checked ? <Ionicons name="checkmark" size={16} color={color.text.onPrimary} /> : null}
      </View>
      {children ?? (
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[type.body, { color: disabled ? color.text.muted : color.text.primary }]}>{label}</Text>
          {!!description && <Text style={[type.caption, { color: color.text.muted }]}>{description}</Text>}
        </View>
      )}
    </Pressable>
  );
}
