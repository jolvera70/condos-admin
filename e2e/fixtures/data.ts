// e2e/fixtures/data.ts — datos de ejemplo de la especificación de Diseño (Sprint 3), tipados contra el contrato
// real del frontend: si el contrato cambia, `tsc` falla aquí.
import { PRIVACY_VERSION } from "../../content/avisoPrivacidad";
import type { AttachmentDto, CommentDto, TaskDto } from "../../components/tasks/api";
import type { AccountStatement, BillingSummary, ChargeDto, PaymentDto, PaymentInfo, StatementSummary } from "../../lib/types/api";

export const ORG = "000000000000000000000a01";
export const BOARD = "000000000000000000000b01";
export const UNIT = "000000000000000000000c01";

/** JWT de prueba: no firmado, relleno de baja entropía (DoD gitleaks). El front no valida la firma. */
export function testJwt(sub: string): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub, exp: 4102444800 })}.${"t".repeat(32)}`;
}

export type Role = "CONDOMINO" | "ADMINISTRADOR" | "SUPERVISOR" | "OPERATIVO" | "SUPERADMIN";
// S12-04: por defecto el usuario ya aceptó la versión vigente del aviso de privacidad (si no, PrivacyGate bloquea).
export function me(role: Role, name?: string | null, privacy: { acceptedVersion: string | null } | null = { acceptedVersion: PRIVACY_VERSION }) {
  return { id: `u-${role.toLowerCase()}`, email: `${role.toLowerCase()}@example.test`, name: name ?? null,
    roles: [role], orgs: [{ orgId: ORG, role }], privacy };
}

export const units = [{ id: UNIT, boardId: BOARD, orgId: ORG, identifier: "Torre A-302", status: "ACTIVE" }];

// Todos los enums del backend aparecen en los datos: ninguno debe verse en la UI.
export const charges: ChargeDto[] = [
  { id: "ch1", concept: "Cuota de mantenimiento noviembre 2026", amount: "1800.00", paidAmount: "900.00", period: "2026-11", dueDate: "2026-11-20T06:00:00Z", status: "OVERDUE" },
  { id: "ch2", concept: "Cuota de mantenimiento diciembre 2026", amount: "1800.00", paidAmount: "0.00", period: "2026-12", dueDate: "2026-12-20T06:00:00Z", status: "PENDING" },
  { id: "ch3", concept: "Cuota de mantenimiento octubre 2026", amount: "1800.00", paidAmount: "1800.00", period: "2026-10", dueDate: "2026-10-20T06:00:00Z", status: "PAID" },
  { id: "ch4", concept: "Cuota extraordinaria pintura", amount: "500.00", paidAmount: "0.00", dueDate: "2026-12-30T06:00:00Z", status: "CANCELLED" },
  { id: "ch5", concept: "Ajuste de agua", amount: "300.00", paidAmount: "150.00", dueDate: "2026-12-28T06:00:00Z", status: "PARTIALLY_PAID" },
  { id: "ch6", concept: "Cargo con estado futuro", amount: "100.00", paidAmount: "0.00", dueDate: "2026-12-29T06:00:00Z", status: "REFUNDED" },
];
export const payments: PaymentDto[] = [
  { id: "p1", amount: "1800.00", method: "TRANSFER", reconciliationStatus: "RECONCILED", createdAt: "2026-10-18T17:00:00Z" },
  { id: "p2", amount: "900.00", method: "CASH", reconciliationStatus: "PENDING", createdAt: "2026-11-25T17:00:00Z" },
  { id: "p3", amount: "50.00", method: "CARD", reconciliationStatus: "REJECTED", createdAt: "2026-12-01T17:00:00Z" },
  { id: "p4", amount: "75.00", method: "DEPOSIT", reconciliationStatus: "RECONCILED", createdAt: "2026-12-02T17:00:00Z" },
];
export const summary: StatementSummary = {
  balance: "2700.00", overdue: "900.00", upcoming: "1800.00", creditBalance: "0.00", overdueCount: 1,
  totalCharged: "5400.00", totalPaid: "2700.00",
  nextDue: { chargeId: "ch2", concept: "Cuota de mantenimiento diciembre 2026", dueDate: "2026-12-20T06:00:00Z", remaining: "1800.00" },
};
export const summaryUpToDate: StatementSummary = { ...summary, balance: "0.00", overdue: "0.00", upcoming: "0.00", overdueCount: 0, nextDue: null };

export function statement(s: StatementSummary = summary, c: ChargeDto[] = charges, p: PaymentDto[] = payments): AccountStatement {
  const page = (n: number) => ({ page: 0, size: 100, totalElements: n, totalPages: n ? 1 : 0 });
  return { unitId: UNIT, boardId: BOARD, totalCharged: s.totalCharged, totalPaid: s.totalPaid, balance: s.balance,
    creditBalance: s.creditBalance, charges: c, payments: p, summary: s, chargesPage: page(c.length), paymentsPage: page(p.length) };
}

export const CLABE_OK = "032180000118359719"; // ejemplo público de la documentación de Banxico (vectores de QA)
export const paymentInfo: PaymentInfo = {
  configured: true, bankName: "IXE", accountHolder: "Condominio Ejemplo AC", clabe: CLABE_OK,
  instructions: "Transfiere y conserva tu comprobante.", updatedAt: "2026-12-01T17:00:00Z", lastChange: null,
  references: [{ unitId: UNIT, identifier: "Torre A-302", reference: "Torre A-302" }],
};
export const paymentInfoEmpty: PaymentInfo = { configured: false };

export const announcements = [
  { id: "a1", title: "Corte de agua el sábado", createdAt: "2026-12-14T15:00:00Z" },
  { id: "a2", title: "Asamblea ordinaria", createdAt: "2026-12-10T15:00:00Z" },
];

/** S5-02 (S3-08): resumen de cobranza del panel del administrador. */
export const BOARD2 = "000000000000000000000b02";
export const boards = [
  { id: BOARD, orgId: ORG, name: "Torres del Sol", status: "ACTIVE", supervisorName: "Ana López" },
  { id: BOARD2, orgId: ORG, name: "Arboledas", status: "ACTIVE" },
];
export function billingSummary(over: Partial<BillingSummary> = {}): BillingSummary {
  return {
    period: "2026-12", collected: "86400.00", collectedPrevious: "80000.00", outstanding: "21600.00", unitsWithBalance: 12,
    delinquencyRate: 18.4, pendingReconciliation: { count: 3, amount: "5400.00" },
    byBoard: [
      { boardId: BOARD, units: 40, collectionRate: 72.5, delinquentUnits: 8, pendingPayments: 3 },
      { boardId: BOARD2, units: 20, collectionRate: 95, delinquentUnits: 1, pendingPayments: 0 },
    ],
    ...over,
  };
}

/* ---------------- S7: flujo de tareas (§D7.9) ---------------- */

/** Luis Pérez es el operativo de la sesión (sub u-operativo); Ana López, la supervisora. */
export const LUIS = "u-operativo";
export const people = [
  { id: LUIS, fullName: "Luis Pérez", email: "luis@example.test", orgs: [{ orgId: ORG, role: "OPERATIVO", status: "ACTIVE" }] },
  { id: "u-supervisor", fullName: "Ana López", email: "ana@example.test", orgs: [{ orgId: ORG, role: "SUPERVISOR", status: "ACTIVE" }] },
  { id: "u-condo", fullName: "Marta Ruiz", email: "marta@example.test", orgs: [{ orgId: ORG, role: "CONDOMINO", status: "ACTIVE" }] },
];

// Todos los enums de tarea aparecen en los datos: ninguno debe verse en la UI.
export const tasks: TaskDto[] = [
  { id: "t1", boardId: BOARD, orgId: ORG, title: "Reparar fuga en la cisterna", description: "Torre A, cuarto de máquinas.",
    assigneeId: LUIS, dueDate: "2026-12-12", status: "OPEN", reportedBy: "u-condo", createdAt: "2026-12-10T15:00:00Z", updatedAt: "2026-12-10T15:00:00Z" },
  { id: "t2", boardId: BOARD, orgId: ORG, title: "Pintar barandal del acceso", description: "",
    assigneeId: LUIS, dueDate: "2026-12-15", status: "IN_PROGRESS", reportedBy: "u-supervisor", createdAt: "2026-12-11T15:00:00Z", updatedAt: "2026-12-14T15:00:00Z" },
  { id: "t3", boardId: BOARD, orgId: ORG, title: "Cambiar luminarias del estacionamiento", description: "Seis lámparas LED.",
    assigneeId: LUIS, dueDate: "2026-12-14", status: "DONE", reportedBy: "u-supervisor", createdAt: "2026-12-08T15:00:00Z",
    updatedAt: "2026-12-14T17:00:00Z", completedAt: "2026-12-14T17:00:00Z" },
  { id: "t4", boardId: BOARD, orgId: ORG, title: "Revisar bomba de la alberca", status: "OPEN", createdAt: "2026-12-12T15:00:00Z", updatedAt: "2026-12-12T15:00:00Z" },
  { id: "t5", boardId: BOARD, orgId: ORG, title: "Podar el área verde norte", status: "CANCELED", assigneeId: LUIS, createdAt: "2026-12-01T15:00:00Z", updatedAt: "2026-12-02T15:00:00Z" },
  { id: "t6", boardId: BOARD, orgId: ORG, title: "Tarea archivada", status: "ARCHIVED", createdAt: "2026-11-01T15:00:00Z" },
];

const KEY = (n: string) => `orgs/${ORG}/task-attachment/${n}`;
export const evidenceT3: AttachmentDto[] = [
  { id: "a1", key: KEY("a1.png"), contentType: "image/png", size: 68, phase: "BEFORE", createdBy: LUIS, createdAt: "2026-12-14T16:20:00Z" },
  { id: "a2", key: KEY("a2.png"), contentType: "image/png", size: 68, phase: "AFTER", createdBy: LUIS, createdAt: "2026-12-14T16:55:00Z" },
  { id: "a3", key: KEY("a3.pdf"), contentType: "application/pdf", size: 1200, phase: null, createdBy: "u-supervisor", createdAt: "2026-12-14T18:00:00Z" },
];
export const commentsT3: CommentDto[] = [
  { id: "c1", taskId: "t3", authorId: "u-supervisor", text: "Quedó muy bien, gracias.", createdAt: Date.parse("2026-12-14T19:00:00Z") },
];

/** PNG de 1×1 (gris) para las miniaturas simuladas. */
export const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==", "base64");
