/**
 * DataTable (S5-02, S3-08): tabla de datos del sistema "Cantera e Índigo".
 * Escritorio: encabezados en caption sentence case sobre cantera-50 (nunca en MAYÚSCULAS), filas de 56 px,
 * columnas numéricas alineadas a la derecha. Móvil (< breakpointMobile): cada fila se ve como `ListRow`.
 * Roles ARIA table/row/columnheader/cell para lectores de pantalla.
 */
import React from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { color, layout, space, type } from "../tokens";
import { webFocus } from "./Button";
import { ListRow } from "./DataDisplay";

export type DataTableColumn<T> = {
  key: string;
  header: string;
  /** Peso relativo del ancho (flex). */
  flex?: number;
  align?: "left" | "right";
  render: (row: T) => React.ReactNode;
};

export type DataTableMobileRow = {
  title: string;
  subtitle?: string;
  trailing?: React.ReactNode;
  trailingSub?: React.ReactNode;
  /** S10-05: acciones visibles bajo la fila en móvil; van fuera de la fila pulsable (sin controles anidados). */
  actions?: React.ReactNode;
  onPress?: () => void;
};

export function DataTable<T>({ columns, rows, rowKey, mobileRow, testID, accessibilityLabel, forceMobile, onRowPress, rowLabel }: {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Cómo se ve cada fila en móvil (ListRow). */
  mobileRow: (row: T) => DataTableMobileRow;
  testID?: string;
  accessibilityLabel?: string;
  forceMobile?: boolean;
  /** S7 (§D7.3): en escritorio la fila completa es pulsable (role button, hover sunken, foco visible). */
  onRowPress?: (row: T) => void;
  /** Nombre accesible de la fila pulsable. */
  rowLabel?: (row: T) => string;
}) {
  const { width } = useWindowDimensions();
  const mobile = forceMobile ?? width < layout.breakpointMobile;

  if (mobile) {
    return (
      <View testID={testID} role="list" aria-label={accessibilityLabel}>
        {rows.map((r, i) => {
          const m = mobileRow(r);
          return (
            <View key={rowKey(r)} role="listitem">
              <ListRow testID={testID ? `${testID}-row-${rowKey(r)}` : undefined} title={m.title} subtitle={m.subtitle}
                trailing={m.trailing} trailingSub={m.trailingSub} onPress={m.onPress} last={!!m.actions || i === rows.length - 1} />
              {m.actions ? (
                <View testID={testID ? `${testID}-actions-${rowKey(r)}` : undefined}
                  style={{ paddingHorizontal: space[4], paddingBottom: space[3], borderBottomWidth: i === rows.length - 1 ? 0 : 1, borderBottomColor: color.border.subtle }}>
                  {m.actions}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    );
  }

  const cell = (c: DataTableColumn<T>) => ({
    flex: c.flex ?? 1, minWidth: 0, alignItems: (c.align === "right" ? "flex-end" : "flex-start") as "flex-end" | "flex-start",
    justifyContent: "center" as const,
  });

  return (
    <View testID={testID} role="table" aria-label={accessibilityLabel}>
      <View role="row" style={{ flexDirection: "row", gap: space[3], paddingHorizontal: space[4], paddingVertical: space[2], backgroundColor: color.bg.page, borderBottomWidth: 1, borderBottomColor: color.border.subtle }}>
        {columns.map((c) => (
          <View key={c.key} role="columnheader" style={cell(c)}>
            <Text testID={testID ? `${testID}-header-${c.key}` : undefined} style={[type.caption, { color: color.text.muted, textTransform: "none" }]}>{c.header}</Text>
          </View>
        ))}
      </View>
      {rows.map((r, i) => {
        const rowStyle = { flexDirection: "row" as const, gap: space[3], minHeight: 56, paddingHorizontal: space[4], paddingVertical: space[2], borderBottomWidth: i === rows.length - 1 ? 0 : 1, borderBottomColor: color.border.subtle };
        const cells = columns.map((c) => {
          const v = c.render(r);
          return (
            <View key={c.key} role="cell" style={cell(c)}>
              {typeof v === "string" || typeof v === "number"
                ? <Text style={[type.body, { color: color.text.primary, textAlign: c.align === "right" ? "right" : "left", fontVariant: ["tabular-nums"] }]}>{v}</Text>
                : v}
            </View>
          );
        });
        if (onRowPress) {
          return (
            <Pressable key={rowKey(r)} testID={testID ? `${testID}-row-${rowKey(r)}` : undefined} onPress={() => onRowPress(r)}
              role="row" accessibilityRole={"row" as any} aria-label={rowLabel?.(r)}
              style={(s: any) => [rowStyle, s.hovered ? { backgroundColor: color.bg.sunken } : null, webFocus(!!s.focused)]}>
              {cells}
            </Pressable>
          );
        }
        return <View key={rowKey(r)} role="row" testID={testID ? `${testID}-row-${rowKey(r)}` : undefined} style={rowStyle}>{cells}</View>;
      })}
    </View>
  );
}
