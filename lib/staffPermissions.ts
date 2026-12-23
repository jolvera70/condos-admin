// lib/staffPermissions.ts — UI-PERSONAL (ui-op-cond.md, tablas "Permisos por rol" de V-1 a V-4): qué ofrece cada vista
// según el rol. ADMINISTRADOR, SUPERVISOR y SUPERADMIN comparten "admin" (el servidor les da los mismos permisos, OC-10).
// La UI solo evita ofrecer lo que el servidor va a negar; el servidor decide.
//
// OC-7 (decisión de Jorge, 2026-12-22): el OPERATIVO SIGUE pudiendo dar de alta áreas comunes y unidades, como hoy
// (el servidor lo permite: AmenityController / UnitController). Si algún día se quita, basta con poner en `false`
// `createAmenity` y `createUnit` del operativo (y quitar OPERATIVO de esos @PreAuthorize, OC-BL-7).
export type StaffMode = "operativo" | "admin";

export type StaffPermissions = {
  createUnit: boolean; editUnit: boolean; residentAccess: boolean; unitStatus: boolean;
  publishAnnouncement: boolean; archiveAnnouncement: boolean; seeArchivedAnnouncements: boolean;
  createExpense: boolean; cancelExpense: boolean; seeCancelledExpenses: boolean;
  createAmenity: boolean; manageAmenity: boolean; seeInactiveAmenities: boolean; cancelReservation: boolean;
};

export const STAFF_PERMISSIONS: Record<StaffMode, StaffPermissions> = {
  operativo: {
    createUnit: true, // OC-7
    editUnit: false, residentAccess: false, unitStatus: true,
    publishAnnouncement: true, archiveAnnouncement: false, seeArchivedAnnouncements: false,
    createExpense: true, cancelExpense: false, seeCancelledExpenses: false,
    createAmenity: true, // OC-7
    manageAmenity: false, seeInactiveAmenities: false, cancelReservation: true,
  },
  admin: {
    createUnit: true, editUnit: true, residentAccess: true, unitStatus: true,
    publishAnnouncement: true, archiveAnnouncement: true, seeArchivedAnnouncements: true,
    createExpense: true, cancelExpense: true, seeCancelledExpenses: true,
    createAmenity: true, manageAmenity: true, seeInactiveAmenities: true, cancelReservation: true,
  },
};

export const permsFor = (mode: StaffMode): StaffPermissions => STAFF_PERMISSIONS[mode];
