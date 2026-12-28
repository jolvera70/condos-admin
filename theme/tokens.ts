/**
 * Condomina — Sistema de diseño "Cantera e Índigo" (fondo claro)
 * Tokens FINALES del Sprint 3 (team/design/theme/tokens.ts). Importar siempre desde `@/theme`.
 *
 * Reglas:
 *  - Ninguna pantalla usa hex/rgba literales: todo sale de `color.*` (semántico), nunca de `palette.*`
 *    salvo en este archivo.
 *  - Contrastes verificados (WCAG 2.1, fórmula de luminancia relativa); ver auditoria-y-sistema.md §2.2.
 */

import { Platform, type TextStyle } from "react-native";

/* ------------------------------------------------------------------ */
/* 1. Paleta base (primitivos). NO usar directo en pantallas.          */
/* ------------------------------------------------------------------ */
export const palette = {
  white: "#FFFFFF",

  /** Cantera: piedra cálida (neutros, superficies, texto). */
  cantera: {
    50: "#F7F4EF", // fondo de página
    100: "#EFEAE2", // superficie hundida / filas alternas / skeleton
    200: "#E3DBCF", // borde decorativo (tarjetas, divisores)
    300: "#D5CBBB",
    400: "#BBAD98",
    500: "#8A7B69", // borde de control (inputs) ≥3:1
    600: "#6E6152", // texto secundario/muted (AA sobre 50/100/blanco)
    700: "#584C40",
    800: "#3F362D",
    900: "#2A241E", // texto principal
  },

  /** Índigo: marca y acción. */
  indigo: {
    50: "#EEF0FA",
    100: "#DFE2F6",
    200: "#C0C6EE",
    300: "#9AA3E2",
    400: "#7380D3",
    500: "#4C59C4", // anillo de foco
    600: "#3B47A8", // primario (botones, links)
    700: "#30398A", // hover / pressed / texto sobre indigo-50
    800: "#262D6C",
    900: "#1D2250", // paneles de marca (login), texto de títulos de marca
  },

  /** Terracota: acento cálido, uso escaso (ilustración, logo, destacados). Nunca para estados. */
  terracota: { 100: "#F6E3D9", 500: "#C0603A", 700: "#9C4421" },

  green: { 50: "#E7F4EC", 100: "#CDE9D8", 600: "#1F7A4D", 700: "#1E6B45" },
  amber: { 50: "#FDF0DA", 100: "#FADFB0", 600: "#B26200", 700: "#8A4B00" },
  red: { 50: "#FCEBE8", 100: "#F8D3CD", 600: "#B42318", 700: "#A3241B" },
} as const;

/* ------------------------------------------------------------------ */
/* 2. Color semántico                                                  */
/* ------------------------------------------------------------------ */
export const color = {
  bg: {
    page: palette.cantera[50],
    surface: palette.white, // tarjetas, tablas, modales
    sunken: palette.cantera[100], // filas alternas, inputs deshabilitados, skeleton
    brand: palette.indigo[900], // panel de marca (login)
    overlay: "rgba(42,36,30,0.48)", // cantera-900 @48%
  },
  text: {
    primary: palette.cantera[900], // 13.98:1 sobre page
    secondary: palette.cantera[700], // 7.59:1
    muted: palette.cantera[600], // 5.48:1 sobre page / 6.01:1 sobre blanco
    placeholder: "#7D6F5E", // 4.88:1 sobre blanco
    onPrimary: palette.white, // 7.92:1 sobre indigo-600
    onBrand: palette.white, // 15.03:1 sobre indigo-900
    onBrandMuted: palette.indigo[200], // 8.99:1 sobre indigo-900
    link: palette.indigo[600], // 7.22:1 sobre page
  },
  border: {
    subtle: palette.cantera[200], // decorativo (no requiere 3:1)
    control: palette.cantera[500], // inputs/checkbox: 4.10:1 sobre blanco
    focus: palette.indigo[500], // 5.42:1 sobre page
  },
  action: {
    primary: palette.indigo[600],
    primaryHover: palette.indigo[700],
    primaryPressed: palette.indigo[800],
    secondaryBg: palette.white,
    secondaryBorder: palette.indigo[600],
    subtleBg: palette.indigo[50], // nav activo, chips seleccionados
    subtleText: palette.indigo[700], // 8.89:1 sobre indigo-50
    danger: palette.red[600], // texto blanco 6.57:1
    disabledBg: palette.cantera[100],
    disabledText: palette.cantera[500],
  },
  feedback: {
    success: { fg: palette.green[700], bg: palette.green[50], border: palette.green[100], solid: palette.green[600] },
    warning: { fg: palette.amber[700], bg: palette.amber[50], border: palette.amber[100], solid: palette.amber[600] },
    error: { fg: palette.red[700], bg: palette.red[50], border: palette.red[100], solid: palette.red[600] },
    info: { fg: palette.indigo[700], bg: palette.indigo[50], border: palette.indigo[100], solid: palette.indigo[600] },
    neutral: { fg: palette.cantera[700], bg: palette.cantera[100], border: palette.cantera[200], solid: palette.cantera[600] },
  },
  accent: palette.terracota[500],
} as const;

export type FeedbackTone = keyof typeof color.feedback;

/* ------------------------------------------------------------------ */
/* 3. Estados de cargo / pago (dominio). Nunca solo color: ícono+texto */
/* ------------------------------------------------------------------ */
export type ChargeStatus = "PAID" | "PENDING" | "OVERDUE" | "PARTIALLY_PAID" | "CANCELLED";
export type ReconciliationStatus = "PENDING" | "RECONCILED" | "REJECTED";

export const chargeStatus: Record<ChargeStatus, { label: string; tone: FeedbackTone; icon: string }> = {
  PAID: { label: "Pagado", tone: "success", icon: "checkmark-circle" },
  PENDING: { label: "Pendiente", tone: "info", icon: "time-outline" },
  OVERDUE: { label: "Vencido", tone: "error", icon: "alert-circle" },
  PARTIALLY_PAID: { label: "Pago parcial", tone: "warning", icon: "pie-chart-outline" },
  CANCELLED: { label: "Cancelado", tone: "neutral", icon: "close-circle-outline" },
};

export const reconciliationStatus: Record<ReconciliationStatus, { label: string; tone: FeedbackTone; icon: string }> = {
  PENDING: { label: "En revisión", tone: "warning", icon: "hourglass-outline" },
  RECONCILED: { label: "Confirmado", tone: "success", icon: "checkmark-done" },
  REJECTED: { label: "Rechazado", tone: "error", icon: "close-circle" },
};

/** S7 (§D7.2): estados de tarea. Etiqueta + tono + ícono; nunca solo color ni el enum crudo. */
export type TaskStatus = "OPEN" | "IN_PROGRESS" | "DONE" | "CANCELED" | "ARCHIVED";
export const taskStatus: Record<TaskStatus, { label: string; plural: string; tone: FeedbackTone; icon: string }> = {
  OPEN: { label: "Pendiente", plural: "Pendientes", tone: "info", icon: "time-outline" },
  IN_PROGRESS: { label: "En curso", plural: "En curso", tone: "warning", icon: "play-circle-outline" },
  DONE: { label: "Terminada", plural: "Terminadas", tone: "success", icon: "checkmark-circle" },
  CANCELED: { label: "Cancelada", plural: "Canceladas", tone: "neutral", icon: "close-circle-outline" },
  ARCHIVED: { label: "Archivada", plural: "Archivadas", tone: "neutral", icon: "archive-outline" },
};

/**
 * UI-PERSONAL (ui-op-cond.md §3.4): estados de las secciones del condominio. Etiqueta + tono + ícono; un valor que no
 * esté aquí se muestra como "Sin estado" (StatusBadge). `null` = ese estado no lleva badge (p. ej. comunicado vigente).
 */
export type StatusMap = Record<string, { label: string; tone: FeedbackTone; icon: string } | null>;
export const unitStatus: StatusMap = {
  ACTIVE: { label: "Activa", tone: "success", icon: "checkmark-circle" },
  INACTIVE: { label: "Dada de baja", tone: "neutral", icon: "remove-circle-outline" },
};
export const amenityStatus: StatusMap = {
  ACTIVE: { label: "Activa", tone: "success", icon: "checkmark-circle" },
  INACTIVE: { label: "Desactivada", tone: "neutral", icon: "pause-circle-outline" },
};
export const announcementStatus: StatusMap = {
  ACTIVE: null,
  ARCHIVED: { label: "Archivado", tone: "neutral", icon: "archive-outline" },
};
export const expenseStatus: StatusMap = {
  ACTIVE: null,
  CANCELLED: { label: "Cancelado", tone: "neutral", icon: "close-circle-outline" },
};
/** PAST es derivado en el cliente: CONFIRMED con fecha anterior a hoy en CDMX. */
export const reservationStatus: StatusMap = {
  CONFIRMED: { label: "Confirmada", tone: "success", icon: "checkmark-circle" },
  CANCELLED: { label: "Cancelada", tone: "neutral", icon: "close-circle-outline" },
  PAST: { label: "Realizada", tone: "neutral", icon: "time-outline" },
};
/** Lo que ve el condómino de su reporte (PR 2). */
export const incidentStatus: StatusMap = {
  OPEN: { label: "Recibida", tone: "info", icon: "time-outline" },
  IN_PROGRESS: { label: "En atención", tone: "warning", icon: "construct-outline" },
  DONE: { label: "Resuelta", tone: "success", icon: "checkmark-circle" },
  CANCELED: { label: "Cancelada", tone: "neutral", icon: "close-circle-outline" },
  ARCHIVED: { label: "Archivada", tone: "neutral", icon: "archive-outline" },
};

/** UI-SUPERADMIN (§3.3): estado de una empresa (tenant-api TenantStatus). */
export const tenantStatus: StatusMap = {
  ACTIVE: { label: "Activa", tone: "success", icon: "checkmark-circle-outline" },
  SUSPENDED: { label: "Suspendida", tone: "warning", icon: "pause-circle-outline" },
  ARCHIVED: { label: "Archivada", tone: "neutral", icon: "archive-outline" },
};

/** Etiquetas de método de pago en español (hoy se muestra "TRANSFER"). */
export const paymentMethodLabels: Record<string, string> = {
  TRANSFER: "Transferencia",
  CASH: "Efectivo",
  CARD: "Tarjeta",
  DEPOSIT: "Depósito",
  OTHER: "Otro",
};

/* ------------------------------------------------------------------ */
/* 4. Tipografía                                                       */
/* ------------------------------------------------------------------ */
/**
 * Familia (decisión pendiente de Arquitectura + Seguridad, ver sprint-3.md §Especificación visual):
 *  - Opción A (recomendada): Inter EMPAQUETADA con @expo-google-fonts/inter + expo-font. Metro copia los .ttf al
 *    bundle; en web expo-font inyecta @font-face con la URL del propio bundle → 0 peticiones a Google en runtime.
 *  - Opción B (respaldo): pila del sistema. Basta con poner USE_INTER = false; no hay que tocar pantallas.
 * En web cada familia lleva la pila de respaldo, así que si Inter no carga nunca cae en Times.
 * Además cada estilo de `type` declara fontWeight, para que la opción B conserve la jerarquía.
 */
export const USE_INTER = true;
const SYSTEM_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const fam = (inter: string): string | undefined =>
  Platform.OS === "web"
    ? (USE_INTER ? `${inter}, ${SYSTEM_STACK}` : SYSTEM_STACK)
    : USE_INTER ? inter : undefined; // undefined en nativo = fuente del sistema (San Francisco / Roboto)

/** fontWeight solo donde ayuda: en Android, combinar una familia Inter_XXX con fontWeight puede hacer que RN caiga a Roboto. */
const fw = (w: TextStyle["fontWeight"]): TextStyle["fontWeight"] => (Platform.OS !== "web" && USE_INTER ? undefined : w);

export const fontFamily = {
  regular: fam("Inter_400Regular"),
  medium: fam("Inter_500Medium"),
  semibold: fam("Inter_600SemiBold"),
  bold: fam("Inter_700Bold"),
  fallback: SYSTEM_STACK,
} as const;

/** Escala (px / lineHeight). Mínimo de cuerpo: 14; 12 solo para metadatos (caption). */
export const type = {
  display: { fontSize: 32, lineHeight: 40, fontFamily: fontFamily.bold, fontWeight: fw("700"), letterSpacing: -0.5 }, // monto "cuánto debo"
  h1: { fontSize: 24, lineHeight: 32, fontFamily: fontFamily.bold, fontWeight: fw("700"), letterSpacing: -0.25 }, // título de página
  h2: { fontSize: 20, lineHeight: 28, fontFamily: fontFamily.semibold, fontWeight: fw("600") },
  h3: { fontSize: 16, lineHeight: 24, fontFamily: fontFamily.semibold, fontWeight: fw("600") }, // título de tarjeta
  body: { fontSize: 15, lineHeight: 22, fontFamily: fontFamily.regular, fontWeight: fw("400") },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontFamily: fontFamily.semibold, fontWeight: fw("600") },
  label: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.medium, fontWeight: fw("500") }, // labels de campo, botones, nav
  caption: { fontSize: 12, lineHeight: 16, fontFamily: fontFamily.medium, fontWeight: fw("500") }, // metadatos, encabezados de tabla
  amount: { fontSize: 15, lineHeight: 22, fontFamily: fontFamily.semibold, fontWeight: fw("600"), fontVariant: ["tabular-nums"] },
  amountLg: { fontSize: 32, lineHeight: 40, fontFamily: fontFamily.bold, fontWeight: fw("700"), fontVariant: ["tabular-nums"] },
} satisfies Record<string, TextStyle>;

/* ------------------------------------------------------------------ */
/* 5. Espaciado (base 4)                                               */
/* ------------------------------------------------------------------ */
export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const;

export const layout = {
  pagePaddingDesktop: space[8], // 32
  pagePaddingMobile: space[4], // 16
  contentMaxWidth: 1120,
  readingMaxWidth: 720, // estado de cuenta / comunicados
  sidebarWidth: 248,
  breakpointMobile: 768,
  minTouch: 44, // tamaño táctil mínimo (px)
  controlHeight: 44, // inputs y botones md
  controlHeightSm: 36, // solo en tablas densas de escritorio, con hitSlop hasta 44
} as const;

/* ------------------------------------------------------------------ */
/* 6. Radios, sombras, bordes                                          */
/* ------------------------------------------------------------------ */
export const radius = { sm: 6, md: 10, lg: 14, xl: 20, pill: 999 } as const;
// Uso: inputs/botones md(10) · tarjetas lg(14) · modales xl(20) · badges pill.

export const shadow = {
  none: {},
  sm: { web: "0 1px 2px rgba(42,36,30,0.06)", native: { elevation: 1, shadowColor: "#2A241E", shadowOpacity: 0.06, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } } },
  md: { web: "0 4px 12px rgba(42,36,30,0.08)", native: { elevation: 3, shadowColor: "#2A241E", shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } } },
  lg: { web: "0 16px 40px rgba(42,36,30,0.16)", native: { elevation: 8, shadowColor: "#2A241E", shadowOpacity: 0.16, shadowRadius: 40, shadowOffset: { width: 0, height: 16 } } },
} as const;
// Uso: tarjetas = borde subtle + sm; menús/popovers = md; modales = lg. Sin sombras gruesas ni bordes negros.

export const focusRing = { web: `0 0 0 3px ${palette.white}, 0 0 0 5px ${palette.indigo[500]}` } as const;

/* ------------------------------------------------------------------ */
/* 7. Iconografía                                                      */
/* ------------------------------------------------------------------ */
/** Ionicons (ya instalado en @expo/vector-icons), variante outline; filled solo para estado activo. */
export const iconSize = { sm: 16, md: 20, lg: 24, xl: 32 } as const;
export const icons = {
  home: "home-outline",
  payments: "card-outline",
  statement: "receipt-outline",
  reservations: "calendar-outline",
  incidents: "construct-outline", // antes alert-circle (confunde con error)
  announcements: "megaphone-outline",
  finances: "pie-chart-outline",
  condos: "business-outline",
  users: "people-outline",
  reports: "bar-chart-outline",
  tasks: "checkbox-outline",
  settings: "settings-outline",
  logout: "log-out-outline",
} as const;

/* ------------------------------------------------------------------ */
/* 8. Movimiento                                                       */
/* ------------------------------------------------------------------ */
export const motion = { fast: 120, base: 200, slow: 320, easing: "cubic-bezier(0.2, 0, 0, 1)" } as const;

export const theme = { palette, color, type, fontFamily, space, layout, radius, shadow, focusRing, iconSize, icons, motion, chargeStatus, reconciliationStatus, taskStatus } as const;
export default theme;
