import { beforeEach, describe, expect, it, vi } from "vitest";

const rows = new Map<string, number>();
type Command = { query: { ipHash: string; windowStart: { $date: string } } };
const prismaMock = {
  $runCommandRaw: vi.fn(async ({ query }: Command): Promise<unknown> => {
    const k = `${query.ipHash}|${Date.parse(query.windowStart.$date)}`;
    rows.set(k, (rows.get(k) ?? 0) + 1);
    return { ok: 1, value: { count: rows.get(k) } };
  }),
  claimAttempt: {
    updateMany: vi.fn(async ({ where }: { where: { ipHash: string; windowStart: Date } }) => {
      const k = `${where.ipHash}|${where.windowStart.getTime()}`;
      const count = rows.get(k) ?? 0;
      if (count > 0) rows.set(k, count - 1);
      return { count: count > 0 ? 1 : 0 };
    }),
    deleteMany: vi.fn(async () => ({ count: 0 })),
  },
};
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { allowAttempt, releaseAttempt, rateKeyHash, clientIpFromHeaders, RATE_RULES } = await import("./rate-limit");
const { takeLoginAttempt } = await import("./login-guard");

const rule = { scope: "test", max: 3, windowMinutes: 15 };
const NOW = Date.UTC(2026, 11, 7, 18, 5);

beforeEach(() => rows.clear());

describe("rate-limit", () => {
  it("deja pasar hasta el máximo y luego bloquea", async () => {
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await allowAttempt(rule, "1.2.3.4", NOW));
    expect(results).toEqual([true, true, true, false]);
  });

  it("la ventana siguiente empieza de cero", async () => {
    for (let i = 0; i < 4; i++) await allowAttempt(rule, "1.2.3.4", NOW);
    expect(await allowAttempt(rule, "1.2.3.4", NOW + 15 * 60 * 1000)).toBe(true);
  });

  it("de una ráfaga simultánea solo pasan los permitidos", async () => {
    const results = await Promise.all(Array.from({ length: 50 }, () => allowAttempt(rule, "1.2.3.4", NOW)));
    expect(results.filter(Boolean)).toHaveLength(rule.max);
  });

  it("un intento regresado vuelve a estar disponible", async () => {
    for (let i = 0; i < 3; i++) await allowAttempt(rule, "a", NOW);
    await releaseAttempt(rule, "a", NOW);
    expect(await allowAttempt(rule, "a", NOW)).toBe(true);
    expect(await allowAttempt(rule, "a", NOW)).toBe(false);
  });

  it("si choca al crear el contador lo repite en vez de dejar pasar sin contar", async () => {
    for (let i = 0; i < 3; i++) await allowAttempt(rule, "b", NOW);
    prismaMock.$runCommandRaw.mockRejectedValueOnce(new Error("E11000 duplicate key"));
    expect(await allowAttempt(rule, "b", NOW)).toBe(false);
  });

  it("guarda la llave como hash, sin mayúsculas ni espacios de más", () => {
    const h = rateKeyHash(rule, " Tania@Mail.com ");
    expect(h).toBe(rateKeyHash(rule, "tania@mail.com"));
    expect(h).not.toContain("tania");
    expect(rateKeyHash({ ...rule, scope: "otro" }, "tania@mail.com")).not.toBe(h);
  });

  it("toma la primera IP de x-forwarded-for", () => {
    const h: Record<string, string> = { "x-forwarded-for": "203.0.113.7, 10.0.0.1" };
    expect(clientIpFromHeaders((n) => h[n])).toBe("203.0.113.7");
    expect(clientIpFromHeaders(() => null)).toBe("unknown");
  });
});

describe("takeLoginAttempt", () => {
  const OWNER = "duena@estudio.test";
  const fail = (ip: string, device: string | null = null) => takeLoginAttempt(OWNER, ip, device, NOW);

  it("bloquea una IP después de 10 fallidos, y entrar bien no gasta intentos", async () => {
    for (let i = 0; i < 30; i++) await (await fail("1.1.1.1"))!();
    for (let i = 0; i < RATE_RULES.loginIp.max; i++) expect(await fail("1.1.1.1")).not.toBeNull();
    expect(await fail("1.1.1.1")).toBeNull();
  });

  it("una sola IP no puede bloquear el correo de la dueña en otra conexión", async () => {
    for (let i = 0; i < 200; i++) await fail("6.6.6.6");
    expect(await fail("1.1.1.1")).not.toBeNull();
  });

  it("ni un ataque desde muchas IP bloquea el celular donde ella ya había entrado", async () => {
    for (let i = 0; i < 200; i++) await fail(`6.6.${i}.1`);
    expect(await fail("1.1.1.1")).toBeNull();
    expect(await fail("1.1.1.1", "su-celular")).not.toBeNull();
  });

  it("un navegador conocido también tiene tope", async () => {
    for (let i = 0; i < RATE_RULES.loginDevice.max; i++) expect(await fail("1.1.1.1", "robado")).not.toBeNull();
    expect(await fail("1.1.1.1", "robado")).toBeNull();
  });
});
