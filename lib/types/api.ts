// lib/types/api.ts
// Tipos de respuesta del backend usados por las pantallas del Sprint 3 (y por los fixtures E2E de QA): un
// fixture desactualizado falla en `tsc`. Montos: number o string decimal ("1800.00"); fechas: ISO-8601 UTC.

export type Money = number | string;

export type ChargeStatusApi = "PENDING" | "PARTIALLY_PAID" | "PAID" | "OVERDUE" | "CANCELLED" | (string & {});
export type ReconciliationStatusApi = "PENDING" | "RECONCILED" | "REJECTED" | (string & {});
export type PaymentMethodApi = "TRANSFER" | "CASH" | "CARD" | "DEPOSIT" | "OTHER" | (string & {});

export type ChargeDto = {
  id: string;
  boardId?: string;
  orgId?: string;
  unitId?: string;
  type?: "REGULAR" | "EXTRAORDINARY" | (string & {});
  concept: string;
  amount: Money;
  paidAmount?: Money | null;
  period?: string | null;
  dueDate?: string | null;
  status: ChargeStatusApi;
};

export type PaymentDto = {
  id: string;
  unitId?: string;
  amount: Money;
  method?: PaymentMethodApi | null;
  reconciliationStatus?: ReconciliationStatusApi | null;
  reportedAt?: string | null;
  createdAt?: string | null;
  chargeIds?: string[] | null;
  receiptFileId?: string | null;
  /** S5-01: motivo del rechazo (texto plano, lo ve el condómino). */
  rejectionReason?: string | null;
};

export type NextDue = { chargeId: string; concept: string; dueDate: string; remaining: Money };

/** S3-05: GET /billing/account-statement/summary y `summary` del estado de cuenta. */
export type StatementSummary = {
  balance: Money;
  overdue: Money;
  upcoming: Money;
  creditBalance: Money;
  overdueCount: number;
  totalCharged: Money;
  totalPaid: Money;
  nextDue: NextDue | null;
};

export type PageInfo = { page: number; size: number; totalElements: number; totalPages: number };

/** S3-05: GET /billing/account-statement (campos de siempre + summary y paginación). */
export type AccountStatement = {
  unitId: string;
  boardId?: string | null;
  totalCharged: Money;
  totalPaid: Money;
  balance: Money;
  creditBalance?: Money | null;
  charges: ChargeDto[];
  payments: PaymentDto[];
  summary: StatementSummary;
  chargesPage: PageInfo;
  paymentsPage: PageInfo;
};

/** S3-04: GET /board/boards/{id}/payment-info. */
export type PaymentInfo = {
  configured: boolean;
  bankName?: string;
  accountHolder?: string;
  clabe?: string;
  instructions?: string | null;
  updatedAt?: string | null;
  lastChange?: { at: string; byName?: string | null; last4: string } | null;
  references?: { unitId: string; identifier: string; reference: string }[];
};

export type PaymentInfoInput = { bankName: string; accountHolder: string; clabe: string; instructions?: string | null };

/** S5-01 (S3-08): GET /billing/stats/summary?orgId&period. */
export type BoardSummaryDto = {
  boardId: string;
  units: number;
  collectionRate: number;
  delinquentUnits: number;
  pendingPayments?: number;
};
export type BillingSummary = {
  period: string;
  collected: Money;
  collectedPrevious: Money;
  outstanding: Money;
  unitsWithBalance: number;
  delinquencyRate: number;
  pendingReconciliation: { count: number; amount: Money };
  byBoard: BoardSummaryDto[];
};
