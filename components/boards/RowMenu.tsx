// components/boards/RowMenu.tsx — UI-PERSONAL (ui-op-cond.md P4): acciones de una fila. Escritorio: botón "Acciones"
// con un Menu anclado (mismo cálculo que Usuarios); móvil: la fila abre el Menu como hoja inferior.
import React, { useRef, useState } from "react";
import { Dimensions, Text, View, useWindowDimensions } from "react-native";
import { Button, Menu, color, layout, space, type, type MenuItem } from "@/theme";

const MENU_WIDTH = 260;

function place(r: { x: number; y: number; w: number; h: number }, items: number) {
  const win = Dimensions.get("window");
  const height = items * layout.minTouch + 72;
  const below = r.y + r.h + 4;
  const top = below + height <= win.height - space[2] ? below : Math.max(space[2], r.y - height - 4);
  const left = Math.min(Math.max(space[2], r.x + r.w - MENU_WIDTH), win.width - MENU_WIDTH - space[2]);
  return { top, left };
}

export type RowMenuState<T> = {
  item: T | null;
  at?: { top: number; left: number };
  mobile: boolean;
  open: (key: string, item: T, itemCount: number) => void;
  anchor: (key: string) => (node: View | null) => void;
  close: () => void;
};

export function useRowMenu<T>(): RowMenuState<T> {
  const anchors = useRef<Record<string, View | null>>({});
  const [state, setState] = useState<{ item: T; at?: { top: number; left: number } } | null>(null);
  const { width } = useWindowDimensions();
  const mobile = width < layout.breakpointMobile;
  return {
    item: state?.item ?? null,
    at: state?.at,
    mobile,
    open: (key, item, n) => {
      const node: any = anchors.current[key];
      if (!mobile && node?.measureInWindow) node.measureInWindow((x: number, y: number, w: number, h: number) => setState({ item, at: place({ x, y, w, h }, n) }));
      else setState({ item });
    },
    anchor: (key) => (node) => { anchors.current[key] = node; },
    close: () => setState(null),
  };
}

export function RowMenu<T>({ menu, items, title, subtitle, testID }: {
  menu: RowMenuState<T>; items: (item: T) => MenuItem[]; title?: (item: T) => string; subtitle?: (item: T) => string; testID?: string;
}) {
  const it = menu.item;
  return (
    <Menu visible={!!it} onClose={menu.close} testID={testID} anchor={menu.at ? "top-right" : "sheet"} at={menu.at}
      items={it ? items(it).map((m) => ({ ...m, onPress: () => { menu.close(); m.onPress(); } })) : []}
      header={it && title ? (
        <View style={{ gap: 2, maxWidth: MENU_WIDTH }}>
          <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.primary }]}>{title(it)}</Text>
          {subtitle ? <Text numberOfLines={1} style={[type.caption, { color: color.text.muted }]}>{subtitle(it)}</Text> : null}
        </View>
      ) : undefined} />
  );
}

/** Botón "Acciones" de la fila (escritorio). */
export function ActionsButton<T>({ menu, rowKey, item, count, label, testID }: {
  menu: RowMenuState<T>; rowKey: string; item: T; count: number; label: string; testID?: string;
}) {
  return (
    <View ref={menu.anchor(rowKey)} collapsable={false}>
      <Button testID={testID} label="Acciones" icon="chevron-down" iconPosition="right" variant="secondary"
        accessibilityLabel={`Acciones para ${label}`} onPress={() => menu.open(rowKey, item, count)} />
    </View>
  );
}
