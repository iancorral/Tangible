import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  appointment: { findMany: vi.fn() },
  bookingRequest: { findMany: vi.fn() },
  note: { findMany: vi.fn() },
  availabilityOverride: { findFirst: vi.fn() },
  blockedDate: { findFirst: vi.fn() },
  workSchedule: { findFirst: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { BOOKING_HORIZON_DAYS, getPublicBusyIntervals, isBeyondHorizon, isSlotBookable, overlapsAny } from "./availability";
import { chihuahuaToUTC } from "./timezone";

// El reloj se fija el 10 de marzo de 2030 a mediodía; las citas son del 12.
const at = (h: number, m = 0) => chihuahuaToUTC(2030, 3, 12, h, m);
const STUDIO = "6a0000000000000000000aaa";

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"], now: chihuahuaToUTC(2030, 3, 10, 12, 0) });
  prismaMock.appointment.findMany.mockResolvedValue([]);
  prismaMock.bookingRequest.findMany.mockResolvedValue([]);
  prismaMock.note.findMany.mockResolvedValue([]);
  prismaMock.availabilityOverride.findFirst.mockResolvedValue(null);
  prismaMock.blockedDate.findFirst.mockResolvedValue(null);
  prismaMock.workSchedule.findFirst.mockResolvedValue({ isDayOff: false, startTime: "10:00", endTime: "19:00" });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("overlapsAny", () => {
  const busy = [{ start: at(10).getTime(), end: at(11).getTime() }];

  it("detecta traslapes y permite que se toquen los bordes", () => {
    expect(overlapsAny(at(10, 30), at(11, 30), busy)).toBe(true);
    expect(overlapsAny(at(11), at(12), busy)).toBe(false);
    expect(overlapsAny(at(9), at(10), busy)).toBe(false);
  });
});

describe("getPublicBusyIntervals", () => {
  it("las citas llevan 30 min de margen; las notas que apartan, no", async () => {
    prismaMock.appointment.findMany.mockResolvedValue([{ date: at(10), endDate: at(11) }]);
    prismaMock.note.findMany.mockResolvedValue([{ startAt: at(15), endAt: at(16) }]);

    const busy = await getPublicBusyIntervals(STUDIO, at(0), at(24));

    expect(busy).toEqual([
      { start: at(10).getTime(), end: at(11, 30).getTime() },
      { start: at(15).getTime(), end: at(16).getTime() },
    ]);
    expect(prismaMock.note.findMany.mock.calls[0][0].where.blocksSchedule).toBe(true);
    // Solo mira citas y notas de ESTE estudio.
    expect(prismaMock.appointment.findMany.mock.calls[0][0].where.studioId).toBe(STUDIO);
    expect(prismaMock.note.findMany.mock.calls[0][0].where.studioId).toBe(STUDIO);
  });

  it("una solicitud sin contestar aparta su horario solo mientras no venza", async () => {
    prismaMock.bookingRequest.findMany.mockResolvedValue([{ date: at(12), endDate: at(13) }]);

    expect(await getPublicBusyIntervals(STUDIO, at(0), at(24))).toEqual([
      { start: at(12).getTime(), end: at(13, 30).getTime() },
    ]);
    expect(prismaMock.bookingRequest.findMany.mock.calls[0][0].where).toMatchObject({
      studioId: STUDIO,
      status: "PENDING",
      expiresAt: { gt: new Date() },
    });
  });
});

describe("isSlotBookable", () => {
  it("una nota que aparta horario bloquea la reserva pública", async () => {
    prismaMock.note.findMany.mockResolvedValue([{ startAt: at(15), endAt: at(16) }]);
    expect(await isSlotBookable(STUDIO, at(15, 30), 60)).toEqual({ ok: false, reason: "Ese horario ya no está disponible" });
    expect(await isSlotBookable(STUDIO, at(16), 60)).toEqual({ ok: true });
  });

  it("respeta el margen después de una cita", async () => {
    prismaMock.appointment.findMany.mockResolvedValue([{ date: at(10), endDate: at(11) }]);
    expect((await isSlotBookable(STUDIO, at(11), 60)).ok).toBe(false);
    expect((await isSlotBookable(STUDIO, at(11, 30), 60)).ok).toBe(true);
  });

  it("rechaza fuera del horario de atención y fechas pasadas", async () => {
    expect((await isSlotBookable(STUDIO, at(18, 30), 60)).ok).toBe(false);
    expect((await isSlotBookable(STUDIO, new Date(Date.now() - 60_000), 60)).ok).toBe(false);
  });

  it("solo acepta lo que la página ofrece: hasta 60 días, en punto o y media, con 30 min de anticipación", async () => {
    const last = chihuahuaToUTC(2030, 3, 10 + BOOKING_HORIZON_DAYS, 12, 0);
    expect((await isSlotBookable(STUDIO, last, 60)).ok).toBe(true);
    expect((await isSlotBookable(STUDIO, new Date(last.getTime() + 24 * 3600_000), 60)).ok).toBe(false);
    expect((await isSlotBookable(STUDIO, chihuahuaToUTC(2099, 1, 5, 12, 0), 60)).ok).toBe(false);

    expect((await isSlotBookable(STUDIO, at(12, 7), 60)).ok).toBe(false);
    expect((await isSlotBookable(STUDIO, new Date(at(12).getTime() + 1), 60)).ok).toBe(false);

    vi.setSystemTime(at(11, 45));
    expect((await isSlotBookable(STUDIO, at(12), 60)).ok).toBe(false);
    expect((await isSlotBookable(STUDIO, at(12, 30), 60)).ok).toBe(true);
  });

  it("el último día se cuenta con la fecha de Chihuahua, no la del servidor", () => {
    // 10 de marzo, 11 pm en Chihuahua: en UTC ya es 11.
    const night = chihuahuaToUTC(2030, 3, 10, 23, 0);
    expect(isBeyondHorizon(2030, 5, 9, night)).toBe(false);
    expect(isBeyondHorizon(2030, 5, 10, night)).toBe(true);
  });
});
