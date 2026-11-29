import { chihuahuaToUTC, getChihuahuaParts } from "./timezone";

export type Period = "week" | "month";

export interface PeriodRange {
  /** Inicio incluido: medianoche de Chihuahua del primer día, en UTC. */
  start: Date;
  /** Fin excluido: medianoche de Chihuahua del día siguiente al último. */
  end: Date;
  /** Mediodía UTC del primer día: sirve para poner la etiqueta sin brincos de zona. */
  anchor: Date;
}

/**
 * Semana (lunes a domingo) o mes en hora de Chihuahua, desplazado `offset`
 * periodos hacia atrás (0 = el actual). Única fuente del rango para Inicio e
 * Ingresos: antes Inicio usaba la zona del servidor (UTC en Vercel) y dejaba
 * fuera las citas de después de las 6 pm del último día.
 */
export function chihuahuaPeriodRange(period: Period, offset = 0, now: Date = new Date()): PeriodRange {
  const today = getChihuahuaParts(now);

  if (period === "month") {
    const anchor = new Date(Date.UTC(today.year, today.month - 1 + offset, 1, 12));
    const year = anchor.getUTCFullYear();
    const month = anchor.getUTCMonth() + 1;
    return { start: chihuahuaToUTC(year, month, 1, 0, 0), end: chihuahuaToUTC(year, month + 1, 1, 0, 0), anchor };
  }

  const daysSinceMonday = (today.weekday + 6) % 7;
  const anchor = new Date(Date.UTC(today.year, today.month - 1, today.day - daysSinceMonday + offset * 7, 12));
  const year = anchor.getUTCFullYear();
  const month = anchor.getUTCMonth() + 1;
  const day = anchor.getUTCDate();
  return { start: chihuahuaToUTC(year, month, day, 0, 0), end: chihuahuaToUTC(year, month, day + 7, 0, 0), anchor };
}
