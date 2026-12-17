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
  // Más alto que el de IP: frena a quien reparte intentos entre muchas IP.
  loginEmail: { scope: "login-email", max: 50, windowMinutes: 15 },
  loginDevice: { scope: "login-device", max: 10, windowMinutes: 15 },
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

/**
 * Suma uno y devuelve el total, en una sola operación de MongoDB. El `upsert`
 * de Prisma lee y luego escribe: con peticiones simultáneas chocaba y dejaba
 * pasar sin contar.
 */
async function increment(rule: RateRule, key: string, now: number): Promise<number> {
  const result = (await prisma.$runCommandRaw({
    findAndModify: "ClaimAttempt",
    query: { ipHash: rateKeyHash(rule, key), windowStart: { $date: windowStartFor(rule, now).toISOString() } },
    update: { $inc: { count: 1 } },
    upsert: true,
    new: true,
  })) as { value?: { count?: unknown } };

  const count = Number(result.value?.count);
  if (!Number.isFinite(count)) throw new Error("Respuesta inesperada del contador de intentos");
  return count;
}

/**
 * Aparta un intento y dice si cabe en la ventana. Se llama ANTES de la
 * operación que protege; si solo deben contar los fallidos, se regresa con
 * `releaseAttempt` cuando sale bien.
 */
export async function allowAttempt(rule: RateRule, key: string, now = Date.now()): Promise<boolean> {
  // Limpieza ocasional: Prisma no puede declarar un índice TTL en MongoDB.
  if (Math.random() < 0.02) {
    await prisma.claimAttempt
      .deleteMany({ where: { windowStart: { lt: new Date(now - 2 * 24 * 60 * 60 * 1000) } } })
      .catch(() => {});
  }

  try {
    // Dos primeras peticiones a la vez pueden chocar al crear el contador: se repite.
    const count = await increment(rule, key, now).catch(() => increment(rule, key, now));
    return count <= rule.max;
  } catch (error) {
    // Sin base no hay login ni reservas; el contador no es motivo para bloquear a nadie.
    console.error("Límite de intentos:", error);
    return true;
  }
}

/** Regresa un intento apartado. `now` debe ser el mismo con el que se apartó. */
export async function releaseAttempt(rule: RateRule, key: string, now: number): Promise<void> {
  await prisma.claimAttempt
    .updateMany({
      where: { ipHash: rateKeyHash(rule, key), windowStart: windowStartFor(rule, now), count: { gt: 0 } },
      data: { count: { decrement: 1 } },
    })
    .catch((error) => console.error("Regresar intento:", error));
}
