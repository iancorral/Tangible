/**
 * How an appointment's price splits into money already received and money
 * still owed. Shared by the home metrics and the revenue page so both always
 * report the same figures.
 *
 * - Cobrado: what actually came in, by payment method. A paid appointment counts
 *   in full; one with an anticipo counts only the deposit.
 * - Por cobrar: appointments that already started and still owe money.
 * - Agendado: appointments that haven't happened yet; nothing is owed so far.
 */
import { getAppointmentAmount, isFreeAmount } from "@/lib/pricing";

export const COLLECTED_METHODS = ["CASH", "TRANSFER", "CARD", "UNSPECIFIED"] as const;
export type CollectedMethod = (typeof COLLECTED_METHODS)[number];

/** Where the appointment stands for the money owner. */
export type MoneyState = "PAID" | "DUE" | "UPCOMING" | "FREE";

export type MoneyInput = {
  date: Date;
  finalPrice?: number | null;
  services: { price: number }[];
  paymentStatus?: string | null;
  paymentMethod?: string | null;
  depositPaid?: boolean | null;
  depositAmount?: number | null;
};

export type MoneySplit = {
  amount: number;
  collected: number;
  outstanding: number;
  /** Method the collected part came in with; null when nothing was collected. */
  method: CollectedMethod | null;
  state: MoneyState;
};

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

const RECORDED_METHODS: readonly string[] = ["CASH", "TRANSFER", "CARD"];

// A payment saved without a method still counts as received, just unlabeled.
function toMethod(paymentMethod?: string | null): CollectedMethod {
  return paymentMethod && RECORDED_METHODS.includes(paymentMethod)
    ? (paymentMethod as CollectedMethod)
    : "UNSPECIFIED";
}

export function splitAppointment(appointment: MoneyInput, now: Date): MoneySplit {
  const amount = getAppointmentAmount(appointment);
  if (isFreeAmount(amount)) {
    return { amount: 0, collected: 0, outstanding: 0, method: null, state: "FREE" };
  }

  const deposit = Number(appointment.depositAmount ?? 0) || 0;
  let collected = 0;
  if (appointment.paymentStatus === "PAID") collected = amount;
  // "Anticipo" means the deposit was received even if the toggle wasn't flipped.
  else if (appointment.paymentStatus === "PARTIAL" || appointment.depositPaid) collected = clamp(deposit, amount);

  const outstanding = amount - collected;
  const state: MoneyState =
    outstanding === 0 ? "PAID" : appointment.date.getTime() <= now.getTime() ? "DUE" : "UPCOMING";

  return {
    amount,
    collected,
    outstanding,
    method: collected > 0 ? toMethod(appointment.paymentMethod) : null,
    state,
  };
}

export type MoneySummary = {
  collected: Record<CollectedMethod, number>;
  collectedTotal: number;
  /** Owed by appointments that already started. */
  due: number;
  /** Not yet owed: appointments still ahead in the period. */
  upcoming: number;
  /** Everything the period's appointments are worth: collected + due + upcoming. */
  expectedTotal: number;
  dueCount: number;
  upcomingCount: number;
  freeCount: number;
};

export function summarize(splits: MoneySplit[]): MoneySummary {
  const collected = Object.fromEntries(COLLECTED_METHODS.map((m) => [m, 0])) as Record<CollectedMethod, number>;
  const summary: MoneySummary = {
    collected,
    collectedTotal: 0,
    due: 0,
    upcoming: 0,
    expectedTotal: 0,
    dueCount: 0,
    upcomingCount: 0,
    freeCount: 0,
  };

  for (const split of splits) {
    if (split.state === "FREE") {
      summary.freeCount++;
      continue;
    }
    if (split.method) collected[split.method] += split.collected;
    summary.collectedTotal += split.collected;
    summary.expectedTotal += split.amount;
    if (split.state === "DUE") {
      summary.due += split.outstanding;
      summary.dueCount++;
    } else if (split.state === "UPCOMING") {
      summary.upcoming += split.outstanding;
      summary.upcomingCount++;
    }
  }
  return summary;
}
