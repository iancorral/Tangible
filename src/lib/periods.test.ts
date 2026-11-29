import { describe, expect, it } from "vitest";
import { chihuahuaPeriodRange } from "./periods";
import { chihuahuaToUTC } from "./timezone";

const inRange = (date: Date, r: { start: Date; end: Date }) => date >= r.start && date < r.end;

describe("chihuahuaPeriodRange: mes", () => {
  // Domingo 29 de noviembre de 2026, 4:30 pm en Chihuahua
  const now = chihuahuaToUTC(2026, 11, 29, 16, 30);

  it("va de medianoche a medianoche de Chihuahua", () => {
    const r = chihuahuaPeriodRange("month", 0, now);
    expect(r.start.toISOString()).toBe("2026-11-01T06:00:00.000Z");
    expect(r.end.toISOString()).toBe("2026-12-01T06:00:00.000Z");
  });

  it("incluye la cita del último día a las 6 pm (en UTC ya es otro día)", () => {
    const r = chihuahuaPeriodRange("month", 0, now);
    expect(inRange(chihuahuaToUTC(2026, 11, 30, 18, 0), r)).toBe(true);
    expect(inRange(chihuahuaToUTC(2026, 11, 30, 23, 59), r)).toBe(true);
  });

  it("deja fuera la noche del último día del mes anterior", () => {
    const r = chihuahuaPeriodRange("month", 0, now);
    expect(inRange(chihuahuaToUTC(2026, 10, 31, 20, 0), r)).toBe(false);
    expect(inRange(chihuahuaToUTC(2026, 12, 1, 0, 0), r)).toBe(false);
  });

  it("a las 9 pm del 30 en Chihuahua sigue siendo noviembre aunque en UTC ya sea diciembre", () => {
    const r = chihuahuaPeriodRange("month", 0, chihuahuaToUTC(2026, 11, 30, 21, 0));
    expect(r.start.toISOString()).toBe("2026-11-01T06:00:00.000Z");
  });

  it("el mes anterior cruza bien el cambio de año", () => {
    const r = chihuahuaPeriodRange("month", -1, chihuahuaToUTC(2027, 1, 15, 12, 0));
    expect(r.start.toISOString()).toBe("2026-12-01T06:00:00.000Z");
    expect(r.end.toISOString()).toBe("2027-01-01T06:00:00.000Z");
  });
});

describe("chihuahuaPeriodRange: semana", () => {
  it("va de lunes a domingo en hora de Chihuahua", () => {
    const r = chihuahuaPeriodRange("week", 0, chihuahuaToUTC(2026, 11, 29, 16, 30)); // domingo
    expect(r.start.toISOString()).toBe("2026-11-23T06:00:00.000Z");
    expect(r.end.toISOString()).toBe("2026-11-30T06:00:00.000Z");
    expect(inRange(chihuahuaToUTC(2026, 11, 29, 19, 0), r)).toBe(true);
  });

  it("el lunes a las 12:30 am ya es la semana nueva", () => {
    const r = chihuahuaPeriodRange("week", 0, chihuahuaToUTC(2026, 11, 30, 0, 30));
    expect(r.start.toISOString()).toBe("2026-11-30T06:00:00.000Z");
  });

  it("offset -1 da la semana anterior", () => {
    const r = chihuahuaPeriodRange("week", -1, chihuahuaToUTC(2026, 11, 29, 16, 30));
    expect(r.start.toISOString()).toBe("2026-11-16T06:00:00.000Z");
  });
});
