/**
 * Single source of truth for how much an appointment is worth. Kept free of
 * React so both the API routes and the admin client components derive the same
 * numbers. How that amount splits into collected and owed money lives in
 * `revenue.ts`.
 */

type PricedAppointment = {
  finalPrice?: number | null;
  services: { price: number }[];
};

/**
 * Amount charged for an appointment. An explicit `finalPrice` always wins over
 * the catalog total — including `0`, which is how a courtesy appointment is
 * recorded.
 */
export function getAppointmentAmount(appointment: PricedAppointment): number {
  return appointment.finalPrice != null
    ? Number(appointment.finalPrice)
    : appointment.services.reduce((total, service) => total + service.price, 0);
}

/**
 * Free (courtesy) appointments count as appointments but never as revenue, and
 * they need no payment method.
 */
export function isFreeAmount(amount: number): boolean {
  return amount <= 0;
}
