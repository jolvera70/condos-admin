// components/reports/Bars.tsx — S9-05 (§3.6): gráficas de Reportes sin librería, solo con View y tokens del tema.
// El contenedor es una imagen con una frase resumen (role img + aria-label); las barras internas se ocultan a los
// lectores de pantalla. La tabla de la misma pestaña es la versión equivalente con todos los valores.
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Text, useWindowDimensions, View } from "react-native";
import { Badge, color, layout, radius, space, type, type FeedbackTone } from "@/theme";

const hidden = { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" as const, "aria-hidden": true };

export type HBarItem = {
  key: string; label: string; valueLabel: string;
  /** 0–100: ancho del relleno. */
  pct: number;
  /** Color del relleno (feedback[tone].solid); sin tono → action.primary. */
  tone?: FeedbackTone;
  /** Texto + ícono junto al valor (nunca solo color). */
  badge?: { label: string; tone: FeedbackTone; icon: string };
};

/** Barras horizontales: nombre y valor arriba, pista de 10 px abajo. */
export function HBarList({ items, accessibilityLabel, testID }: { items: HBarItem[]; accessibilityLabel: string; testID?: string }) {
  return (
    <View testID={testID} accessibilityRole="image" role="img" accessibilityLabel={accessibilityLabel} aria-label={accessibilityLabel}
      style={{ gap: space[3] }}>
      <View {...hidden} style={{ gap: space[3] }}>
        {items.map((it) => {
          const pct = Math.max(0, Math.min(100, it.pct));
          return (
            <View key={it.key} testID={testID ? `${testID}-item` : undefined} style={{ minHeight: 44, gap: space[1], justifyContent: "center" }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
                <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.primary, flex: 1, minWidth: 0 }]}>{it.label}</Text>
                <Text style={[type.body, { color: color.text.secondary, fontVariant: ["tabular-nums"] }]}>{it.valueLabel}</Text>
                {it.badge ? <Badge size="sm" label={it.badge.label} tone={it.badge.tone} icon={it.badge.icon} /> : null}
              </View>
              <View style={{ height: 10, borderRadius: radius.pill, backgroundColor: color.bg.sunken, overflow: "hidden" }}>
                <View style={{ width: `${pct}%`, height: "100%", borderRadius: radius.pill,
                  backgroundColor: it.tone ? color.feedback[it.tone].solid : color.action.primary }} />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

export type ColumnItem = {
  key: string; label: string; value: number; valueLabel: string;
  /** Valor de la pista (p. ej. facturado) dibujado detrás de la columna en bg.sunken. */
  trackValue?: number;
};

const CHART_H = 160;

/** Columnas: área de 160 px, valor encima y etiqueta debajo; escala contra el máximo de la serie (mínimo 1). */
export function ColumnChart({ items, accessibilityLabel, testID, fill = color.action.primary }: {
  items: ColumnItem[]; accessibilityLabel: string; testID?: string; fill?: string;
}) {
  const { width } = useWindowDimensions();
  const colW = width < layout.breakpointMobile ? 24 : 32;
  const max = Math.max(1, ...items.map((i) => Math.max(i.value, i.trackValue ?? 0)));
  const h = (v: number) => (v > 0 ? Math.max(2, Math.round((v / max) * (CHART_H - 24))) : 0);
  return (
    <View testID={testID} accessibilityRole="image" role="img" accessibilityLabel={accessibilityLabel} aria-label={accessibilityLabel}>
      <View {...hidden}>
        <View style={{ height: CHART_H, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-around", gap: space[2],
          borderBottomWidth: 1, borderBottomColor: color.border.subtle }}>
          {items.map((it) => (
            <View key={it.key} style={{ alignItems: "center", gap: space[1], flex: 1, minWidth: colW }}>
              <Text style={[type.caption, { color: color.text.secondary, fontVariant: ["tabular-nums"] }]}>{it.valueLabel}</Text>
              <View style={{ width: colW, height: h(Math.max(it.value, it.trackValue ?? 0)), justifyContent: "flex-end",
                backgroundColor: it.trackValue != null ? color.bg.sunken : "transparent", borderTopLeftRadius: radius.sm, borderTopRightRadius: radius.sm, overflow: "hidden" }}>
                <View style={{ width: "100%", height: h(it.value), backgroundColor: fill, borderTopLeftRadius: radius.sm, borderTopRightRadius: radius.sm }} />
              </View>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-around", gap: space[2], paddingTop: space[1] }}>
          {items.map((it) => (
            <Text key={it.key} numberOfLines={1} style={[type.caption, { color: color.text.muted, flex: 1, minWidth: colW, textAlign: "center" }]}>{it.label}</Text>
          ))}
        </View>
      </View>
    </View>
  );
}

/** Leyenda pequeña (cuadro de color + texto) para las gráficas de dos series. */
export function Legend({ items }: { items: { label: string; swatch: string; icon?: keyof typeof Ionicons.glyphMap }[] }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[4] }}>
      {items.map((it) => (
        <View key={it.label} style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
          <View style={{ width: 12, height: 12, borderRadius: radius.sm, backgroundColor: it.swatch, borderWidth: 1, borderColor: color.border.subtle }} />
          <Text style={[type.caption, { color: color.text.secondary }]}>{it.label}</Text>
        </View>
      ))}
    </View>
  );
}
