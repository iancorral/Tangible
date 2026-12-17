import { beforeEach, describe, expect, it } from "vitest";
import { createKnownDevice, readKnownDevice } from "./known-device";

const EMAIL = "duena@estudio.test";
const NOW = Date.UTC(2026, 11, 17, 18);
const DAY = 24 * 60 * 60 * 1000;

beforeEach(() => {
  process.env.NEXTAUTH_SECRET = "test-secret";
});

describe("dispositivo conocido", () => {
  it("se reconoce con su misma cuenta durante 180 días", () => {
    const cookie = createKnownDevice(EMAIL, "dev-1", NOW)!;
    expect(readKnownDevice(cookie, EMAIL, NOW + 179 * DAY)).toBe("dev-1");
    expect(readKnownDevice(cookie, EMAIL, NOW + 181 * DAY)).toBeNull();
  });

  it("no sirve para otra cuenta ni lleva el correo a la vista", () => {
    const cookie = createKnownDevice(EMAIL, "dev-1", NOW)!;
    expect(readKnownDevice(cookie, "otra@estudio.test", NOW)).toBeNull();
    expect(cookie).not.toContain("duena");
  });

  it("rechaza cookies inventadas o alteradas", () => {
    const [id, exp, sig] = createKnownDevice(EMAIL, "dev-1", NOW)!.split(".");
    for (const bad of [undefined, "", "x", `${id}.${exp}`, `${id}.${exp}.${sig}.x`, `dev-2.${exp}.${sig}`, `${id}.${Number(exp) + DAY}.${sig}`, `${id}.${exp}.falsa`]) {
      expect(readKnownDevice(bad, EMAIL, NOW), String(bad)).toBeNull();
    }
  });

  it("sin secreto configurado no reconoce a nadie", () => {
    const cookie = createKnownDevice(EMAIL, "dev-1", NOW)!;
    delete process.env.NEXTAUTH_SECRET;
    expect(createKnownDevice(EMAIL)).toBeNull();
    expect(readKnownDevice(cookie, EMAIL, NOW)).toBeNull();
  });
});
