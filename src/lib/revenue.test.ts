import { describe, expect, it } from "vitest";
import { splitAppointment, summarize, type MoneyInput } from "@/lib/revenue";

const now = new Date("2026-11-20T18:00:00Z");
const past = new Date("2026-11-19T18:00:00Z");
const future = new Date("2026-11-21T18:00:00Z");

const appt = (overrides: Partial<MoneyInput> = {}): MoneyInput => ({
  date: past,
  services: [{ price: 400 }, { price: 100 }],
  paymentStatus: "PENDING",
  paymentMethod: null,
  ...overrides,
});

describe("splitAppointment", () => {
  it("counts a paid appointment in full under its method", () => {
    expect(splitAppointment(appt({ paymentStatus: "PAID", paymentMethod: "TRANSFER" }), now)).toEqual({
      amount: 500,
      collected: 500,
      outstanding: 0,
      method: "TRANSFER",
      state: "PAID",
    });
  });

  it("keeps a paid appointment without method as received, not pending", () => {
    const split = splitAppointment(appt({ paymentStatus: "PAID" }), now);
    expect(split).toMatchObject({ collected: 500, method: "UNSPECIFIED", state: "PAID" });
  });

  it("counts only the deposit of an anticipo; the rest is still owed", () => {
    const split = splitAppointment(
      appt({ paymentStatus: "PARTIAL", paymentMethod: "TRANSFER", depositAmount: 150 }),
      now
    );
    expect(split).toEqual({ amount: 500, collected: 150, outstanding: 350, method: "TRANSFER", state: "DUE" });
  });

  it("counts a deposit marked as paid even before the visit", () => {
    const split = splitAppointment(
      appt({ date: future, depositPaid: true, depositAmount: 150, paymentMethod: "TRANSFER" }),
      now
    );
    expect(split).toMatchObject({ collected: 150, outstanding: 350, state: "UPCOMING" });
  });

  it("ignores a deposit amount that was never marked as paid", () => {
    expect(splitAppointment(appt({ depositAmount: 500 }), now)).toMatchObject({ collected: 0, method: null });
  });

  it("never collects more than the price", () => {
    const split = splitAppointment(appt({ paymentStatus: "PARTIAL", depositAmount: 900 }), now);
    expect(split).toMatchObject({ collected: 500, outstanding: 0, state: "PAID" });
  });

  it("separates owed (already started) from upcoming", () => {
    expect(splitAppointment(appt({ date: past }), now).state).toBe("DUE");
    expect(splitAppointment(appt({ date: now }), now).state).toBe("DUE");
    expect(splitAppointment(appt({ date: future }), now).state).toBe("UPCOMING");
  });

  it("leaves courtesy appointments out of the money", () => {
    expect(splitAppointment(appt({ finalPrice: 0, paymentStatus: "PAID", paymentMethod: "CASH" }), now)).toEqual({
      amount: 0,
      collected: 0,
      outstanding: 0,
      method: null,
      state: "FREE",
    });
  });

  it("uses the final price over the catalog", () => {
    expect(splitAppointment(appt({ finalPrice: 650, paymentStatus: "PAID" }), now).collected).toBe(650);
  });
});

describe("summarize", () => {
  it("adds up collected, owed and upcoming money so they cover the whole period", () => {
    const splits = [
      appt({ paymentStatus: "PAID", paymentMethod: "CASH" }),
      appt({ paymentStatus: "PAID", paymentMethod: "TRANSFER", finalPrice: 300 }),
      appt({ paymentStatus: "PARTIAL", paymentMethod: "TRANSFER", depositAmount: 150 }),
      appt({ paymentStatus: "PENDING" }),
      appt({ date: future }),
      appt({ finalPrice: 0, paymentStatus: "PAID" }),
    ].map((a) => splitAppointment(a, now));

    const summary = summarize(splits);
    expect(summary.collected).toEqual({ CASH: 500, TRANSFER: 450, CARD: 0, UNSPECIFIED: 0 });
    expect(summary.collectedTotal).toBe(950);
    expect(summary.due).toBe(850);
    expect(summary.dueCount).toBe(2);
    expect(summary.upcoming).toBe(500);
    expect(summary.upcomingCount).toBe(1);
    expect(summary.freeCount).toBe(1);
    expect(summary.expectedTotal).toBe(summary.collectedTotal + summary.due + summary.upcoming);
  });
});
