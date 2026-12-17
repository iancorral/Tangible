import { chihuahuaDateKey, formatChihuahuaDate, formatChihuahuaTime } from "@/lib/timezone";

/** Cuánto tiempo aparta el horario una solicitud hecha en el sitio. */
export const REQUEST_HOLD_HOURS = 24;

const HOUR_MS = 60 * 60 * 1000;

/** Solicitud como la ve el panel. */
export type BookingRequestDTO = {
  id: string;
  clientName: string;
  clientPhone: string;
  date: string;
  endDate: string;
  expiresAt: string;
  services: string[];
  /** Su teléfono ya está entre las clientas del estudio. */
  knownClient: boolean;
};

/** Vence en 24 h, o al empezar la cita si es antes. */
export function requestExpiry(appointmentDate: Date, now = new Date()): Date {
  return new Date(Math.min(now.getTime() + REQUEST_HOLD_HOURS * HOUR_MS, appointmentDate.getTime()));
}

export function isExpired(expiresAt: Date | string, now = new Date()): boolean {
  return new Date(expiresAt) <= now;
}

/** "horario apartado hasta mañana a las 9:40", o que ya se liberó. */
export function holdLabel(expiresAt: Date | string, now = new Date()): string {
  const until = new Date(expiresAt);
  if (isExpired(until, now)) return "venció: el horario ya está libre para otras";

  const key = chihuahuaDateKey(until);
  const day =
    key === chihuahuaDateKey(now)
      ? "hoy"
      : key === chihuahuaDateKey(new Date(now.getTime() + 24 * HOUR_MS))
      ? "mañana"
      : `el ${formatChihuahuaDate(until)}`;
  return `horario apartado hasta ${day} a las ${formatChihuahuaTime(until)}`;
}
