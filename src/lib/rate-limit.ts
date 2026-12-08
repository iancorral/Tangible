/**
 * Límite de intentos por ventana fija, guardado en MongoDB (colección
 * ClaimAttempt). Una lectura por intento basta para el tráfico del estudio y
 * evita sumar Redis como servicio y cuenta aparte.
 *
 * La llave se guarda como hash: los contadores nunca tienen la IP, el correo
 * ni el teléfono en claro.
 */
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";

export type RateRule = {
  /** Nombre corto que separa los contadores de cada uso ("login-ip", "booking-phone"…). */
  scope: string;
  max: number;
  windowMinutes: number;
};

export const RATE_RULES = {
  claimIp: { scope: "claim-ip", max: 20, windowMinutes: 15 },
  loginIp: { scope: "login-ip", max: 10, windowMinutes: 15 },
  loginEmail: { scope: "login-email", max: 10, windowMinutes: 15 },
  bookingIp: { scope: "booking-ip", max: 5, windowMinutes: 60 },
  bookingPhone: { scope: "booking-phone", max: 3, windowMinutes: 24 * 60 },
  passwordUser: { scope: "password-user", max: 5, windowMinutes: 15 },
} satisfies Record<string, RateRule>;

/** IP del cliente detrás del proxy de Vercel, que sobrescribe estas cabeceras. */
export function clientIpFromHeaders(get: (name: string) => string | null | undefined): string {
  const forwarded = get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || get("x-real-ip") || "unknown";
}

export function clientIp(req: Request): string {
  return clientIpFromHeaders((name) => req.headers.get(name));
}

export function rateKeyHash(rule: RateRule, key: string): string {
  return createHash("sha256").update(`${rule.scope}:${key.trim().toLowerCase()}`).digest("hex").slice(0, 32);
}

export function windowStartFor(rule: RateRule, now: number): Date {
  const windowMs = rule.windowMinutes * 60 * 1000;
  return new Date(Math.floor(now / windowMs) * windowMs);
}

/** Suma un intento y dice si todavía cabe en la ventana. */
export async function allowAttempt(rule: RateRule, key: string, now = Date.now()): Promise<boolean> {
  const windowStart = windowStartFor(rule, now);
  const ipHash = rateKeyHash(rule, key);

  try {
    // Limpieza ocasional: Prisma no puede declarar un índice TTL en MongoDB.
    if (Math.random() < 0.02) {
      await prisma.claimAttempt
        .deleteMany({ where: { windowStart: { lt: new Date(now - 2 * 24 * 60 * 60 * 1000) } } })
        .catch(() => {});
    }

    const row = await prisma.claimAttempt.upsert({
      where: { ipHash_windowStart: { ipHash, windowStart } },
      update: { count: { increment: 1 } },
      create: { ipHash, windowStart, count: 1 },
    });
    return row.count <= rule.max;
  } catch {
    // Dos peticiones compitiendo por el índice único, o la base sin responder:
    // no es motivo para bloquear a nadie.
    return true;
  }
}

/** Ya rebasó el límite en esta ventana (sin sumar intento). */
export async function isRateLimited(rule: RateRule, key: string, now = Date.now()): Promise<boolean> {
  try {
    const row = await prisma.claimAttempt.findUnique({
      where: { ipHash_windowStart: { ipHash: rateKeyHash(rule, key), windowStart: windowStartFor(rule, now) } },
      select: { count: true },
    });
    return (row?.count ?? 0) >= rule.max;
  } catch {
    return false;
  }
}

/** Suma un intento sin preguntar (p. ej. solo los fallidos en el login). */
export async function recordAttempt(rule: RateRule, key: string, now = Date.now()): Promise<void> {
  await allowAttempt(rule, key, now);
}
