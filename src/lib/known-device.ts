/**
 * "Este navegador ya entró antes con esta cuenta". Es una cookie firmada que se
 * da al iniciar sesión bien. No abre nada por sí sola: solo hace que sus
 * intentos se cuenten aparte, para que alguien que falle a propósito con el
 * correo de la dueña no la deje a ella sin entrar.
 */
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export const DEVICE_COOKIE = "tangible_device";
const TTL_DAYS = 180;

export const DEVICE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/api/auth",
  maxAge: TTL_DAYS * 24 * 60 * 60,
} as const;

/** El correo va en la firma y no en la cookie: solo sirve para esa cuenta. */
function sign(id: string, expiresAt: string, email: string): string | null {
  const secret = process.env.NEXTAUTH_SECRET?.trim();
  if (!secret) return null;
  return createHmac("sha256", secret).update(`login-device|${email}|${id}|${expiresAt}`).digest("base64url");
}

export function createKnownDevice(email: string, id: string = randomUUID(), now = Date.now()): string | null {
  const expiresAt = String(now + TTL_DAYS * 24 * 60 * 60 * 1000);
  const signature = sign(id, expiresAt, email);
  return signature && `${id}.${expiresAt}.${signature}`;
}

/** Identificador del dispositivo si la cookie es válida para ese correo, o null. */
export function readKnownDevice(value: string | undefined, email: string, now = Date.now()): string | null {
  const [id, expiresAt, signature, ...rest] = value?.split(".") ?? [];
  if (!id || !expiresAt || !signature || rest.length > 0) return null;
  if (!(Number(expiresAt) > now)) return null;

  const expected = sign(id, expiresAt, email);
  if (!expected) return null;
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}
