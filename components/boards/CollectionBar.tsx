// components/boards/CollectionBar.tsx — barra de cobranza del Panel general (S5-02), extraída para compartirla con
// Condominios (UI-CONDOMINIOS §A3.3): índigo-600 de 8 px sobre cantera-100, con el porcentaje entero a la derecha.
import React from "react";
import { Text, View } from "react-native";
import { color, radius, space, type } from "@/theme";

export function CollectionBar({ value, name, showLabel = true }: { value: number; name: string; showLabel?: boolean }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], width: "100%" }}>
      <View accessibilityRole="progressbar" aria-label={`Cobranza de ${name}`} accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}
        style={{ flex: 1, height: 8, borderRadius: radius.pill, backgroundColor: color.bg.sunken, overflow: "hidden" }}>
        <View style={{ width: `${pct}%`, height: "100%", backgroundColor: color.action.primary }} />
      </View>
      {showLabel && <Text style={[type.caption, { color: color.text.secondary, minWidth: 44, textAlign: "right", fontVariant: ["tabular-nums"] }]}>{`${Math.round(pct)} %`}</Text>}
    </View>
  );
}
