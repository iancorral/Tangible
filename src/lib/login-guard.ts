import { allowAttempt, RATE_RULES, releaseAttempt, type RateRule } from "@/lib/rate-limit";

/**
 * Aparta un intento de login ANTES de revisar la contraseña; así cien
 * peticiones simultáneas no se cuelan mientras el contador sigue en cero.
 *
 * - Navegador nuevo: cuenta por IP y por correo.
 * - Navegador que ya entró con esa cuenta: cuenta solo contra sí mismo, de modo
 *   que los intentos ajenos no lo bloquean.
 *
 * Devuelve null si ya no hay intentos; si los hay, la función que regresa el
 * intento cuando la contraseña fue correcta (solo cuentan los fallidos).
 */
export async function takeLoginAttempt(
  email: string,
  ip: string,
  deviceId: string | null,
  now = Date.now()
): Promise<(() => Promise<void>) | null> {
  const limits: [RateRule, string][] = deviceId
    ? [[RATE_RULES.loginDevice, deviceId]]
    : [[RATE_RULES.loginIp, ip], [RATE_RULES.loginEmail, email]];

  // En orden: una IP ya bloqueada no debe seguir gastando los intentos del correo.
  for (const [rule, key] of limits) {
    if (!(await allowAttempt(rule, key, now))) return null;
  }
  return async () => {
    await Promise.all(limits.map(([rule, key]) => releaseAttempt(rule, key, now)));
  };
}
