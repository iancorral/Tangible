// Cuenta del panel que existe solo en la base temporal de las pruebas.
export const E2E_USER = {
  email: "tania@e2e.test",
  name: "Tania",
  password: "e2e-password-123",
} as const;

/** Cuentas que las pruebas de seguridad atacan, para no bloquear la de las demás. */
export const E2E_TARGETS = {
  celular: { email: "blanco-celular@e2e.test", name: "Blanco Celular", password: "e2e-blanco-123" },
  escritorio: { email: "blanco-escritorio@e2e.test", name: "Blanco Escritorio", password: "e2e-blanco-123" },
} as const;

export const E2E_PORT = 3100;
export const E2E_DB_PORT = 27099;
