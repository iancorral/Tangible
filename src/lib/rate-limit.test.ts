import { beforeEach, describe, expect, it, vi } from "vitest";

const rows = new Map<string, number>();
const prismaMock = {
  claimAttempt: {
    upsert: vi.fn(async ({ where }: { where: { ipHash_windowStart: { ipHash: string; windowStart: Date } } }) => {
      const k = `${where.ipHash_windowStart.ipHash}|${where.ipHash_windowStart.windowStart.getTime()}`;
      rows.set(k, (rows.get(k) ?? 0) + 1);
      return { count: rows.get(k) };
    }),
    findUnique: vi.fn(async ({ where }: { where: { ipHash_windowStart: { ipHash: string; windowStart: Date } } }) => {
      const k = `${where.ipHash_windowStart.ipHash}|${where.ipHash_windowStart.windowStart.getTime()}`;
      return rows.has(k) ? { count: rows.get(k) } : null;
    }),
    deleteMany: vi.fn(async () => ({ count: 0 })),
  },
};
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { allowAttempt, isRateLimited, recordAttempt, rateKeyHash, clientIpFromHeaders } = await import("./rate-limit");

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

  it("isRateLimited solo pregunta; recordAttempt suma", async () => {
    expect(await isRateLimited(rule, "a@b.c", NOW)).toBe(false);
    for (let i = 0; i < 3; i++) await recordAttempt(rule, "a@b.c", NOW);
    expect(await isRateLimited(rule, "a@b.c", NOW)).toBe(true);
    expect(await isRateLimited(rule, "otra@b.c", NOW)).toBe(false);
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
