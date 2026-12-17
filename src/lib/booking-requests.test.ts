import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  bookingRequest: { findUnique: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() },
  appointment: { create: vi.fn() },
  service: { findMany: vi.fn() },
}));
const hasConfirmedCollision = vi.hoisted(() => vi.fn());
const resolveCustomerId = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/customers", () => ({ resolveCustomerId }));
vi.mock("@/lib/availability", async (original) => ({
  ...(await original<typeof import("./availability")>()),
  hasConfirmedCollision,
}));

import { holdLabel, requestExpiry } from "./booking-requests";
import { confirmRequest, rejectRequest } from "./booking-requests.server";
import { chihuahuaToUTC } from "./timezone";

const STUDIO = "6a0000000000000000000aaa";
const ID = "6b0000000000000000000001";
const at = (day: number, h: number, m = 0) => chihuahuaToUTC(2030, 3, day, h, m);
const now = at(10, 12);

const request = {
  id: ID,
  studioId: STUDIO,
  status: "PENDING",
  date: at(12, 10),
  endDate: at(12, 11),
  expiresAt: at(11, 12),
  clientName: "Lucía Prueba",
  clientPhone: "6145550150",
  serviceIds: ["6c0000000000000000000001"],
};

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.bookingRequest.findUnique.mockResolvedValue(request);
  prismaMock.bookingRequest.findMany.mockResolvedValue([]);
  prismaMock.bookingRequest.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.service.findMany.mockResolvedValue([{ id: request.serviceIds[0] }]);
  hasConfirmedCollision.mockResolvedValue(false);
  resolveCustomerId.mockResolvedValue("6d0000000000000000000001");
});

describe("requestExpiry y holdLabel", () => {
  it("aparta 24 horas, o hasta que empieza la cita si es antes", () => {
    expect(requestExpiry(at(15, 10), now)).toEqual(at(11, 12));
    expect(requestExpiry(at(10, 16), now)).toEqual(at(10, 16));
  });

  it("dice hasta cuándo con el día de Chihuahua, y avisa si ya venció", () => {
    expect(holdLabel(at(10, 19), now)).toMatch(/apartado hasta hoy a las/);
    expect(holdLabel(at(11, 12), now)).toMatch(/apartado hasta mañana a las/);
    expect(holdLabel(at(10, 11), now)).toMatch(/venció/);
  });
});

describe("confirmRequest", () => {
  it("crea la cita y liga a la clienta", async () => {
    expect(await confirmRequest(STUDIO, ID, now)).toEqual({ ok: true });
    expect(prismaMock.appointment.create.mock.calls[0][0].data).toMatchObject({
      studioId: STUDIO,
      status: "CONFIRMED",
      clientPhone: request.clientPhone,
      customerId: "6d0000000000000000000001",
    });
  });

  it("una solicitud vencida se puede confirmar si el horario sigue libre", async () => {
    prismaMock.bookingRequest.findUnique.mockResolvedValue({ ...request, expiresAt: at(10, 9) });
    expect(await confirmRequest(STUDIO, ID, now)).toEqual({ ok: true });
  });

  it("no encima citas ni otra solicitud vigente", async () => {
    hasConfirmedCollision.mockResolvedValue(true);
    expect(await confirmRequest(STUDIO, ID, now)).toMatchObject({ ok: false, status: 409 });

    hasConfirmedCollision.mockResolvedValue(false);
    prismaMock.bookingRequest.findMany.mockResolvedValue([
      { date: at(12, 10, 30), endDate: at(12, 11, 30), clientName: "Otra Clienta" },
    ]);
    const result = await confirmRequest(STUDIO, ID, now);
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("Otra Clienta") });
    expect(prismaMock.appointment.create).not.toHaveBeenCalled();
  });

  it("no crea nada si la fecha ya pasó, si se rechazó o si es de otro estudio", async () => {
    expect(await confirmRequest(STUDIO, ID, at(13, 9))).toMatchObject({ ok: false, status: 409 });
    prismaMock.bookingRequest.findUnique.mockResolvedValue({ ...request, status: "REJECTED" });
    expect(await confirmRequest(STUDIO, ID, now)).toMatchObject({ ok: false, status: 409 });
    prismaMock.bookingRequest.findUnique.mockResolvedValue(null);
    expect(await confirmRequest(STUDIO, ID, now)).toMatchObject({ ok: false, status: 404 });
    expect(prismaMock.bookingRequest.findUnique.mock.calls[0][0].where.studioId).toBe(STUDIO);
    expect(prismaMock.appointment.create).not.toHaveBeenCalled();
  });

  it("dos toques al mismo tiempo crean una sola cita", async () => {
    prismaMock.bookingRequest.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    await Promise.all([confirmRequest(STUDIO, ID, now), confirmRequest(STUDIO, ID, now)]);
    expect(prismaMock.appointment.create).toHaveBeenCalledTimes(1);
  });

  it("si falla al crear la cita, la solicitud vuelve a quedar por confirmar", async () => {
    prismaMock.appointment.create.mockRejectedValue(new Error("sin conexión"));
    await expect(confirmRequest(STUDIO, ID, now)).rejects.toThrow("sin conexión");
    expect(prismaMock.bookingRequest.updateMany.mock.lastCall?.[0].data).toEqual({ status: "PENDING" });
  });
});

describe("rejectRequest", () => {
  it("solo contesta solicitudes pendientes del propio estudio", async () => {
    expect(await rejectRequest(STUDIO, ID)).toEqual({ ok: true });
    expect(prismaMock.bookingRequest.updateMany.mock.calls[0][0].where).toEqual({ id: ID, studioId: STUDIO, status: "PENDING" });
    prismaMock.bookingRequest.updateMany.mockResolvedValue({ count: 0 });
    expect(await rejectRequest(STUDIO, ID)).toMatchObject({ ok: false, status: 409 });
  });
});
