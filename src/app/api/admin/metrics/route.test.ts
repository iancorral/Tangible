import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chihuahuaToUTC } from "@/lib/timezone";

const prismaMock = vi.hoisted(() => ({
  studio: { findUnique: vi.fn() },
  user: { findUnique: vi.fn() },
  appointment: { findMany: vi.fn() },
}));
const sessionMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("next-auth", () => ({ getServerSession: sessionMock }));

import { GET as metrics } from "./route";
import { GET as revenue } from "../revenue/route";

const STUDIO_ID = "6a00000000000000000000aa";
const STUDIO = { id: STUDIO_ID, slug: "tangible", name: "Tangible", shortName: "Tangible", logoPath: null, features: { rewards: true, publicBooking: true } };

type Appt = { id: string; clientName: string; date: Date; status: string; finalPrice: number | null; paymentMethod: string | null; paymentStatus: string; services: { id: string; name: string; price: number; duration: number }[] };
const svc = { id: "s1", name: "Baño de polygel o acrílico", price: 500, duration: 60 };
const appt = (id: string, date: Date, extra: Partial<Appt> = {}): Appt => ({ id, clientName: `Clienta ${id}`, date, status: "CONFIRMED", finalPrice: null, paymentMethod: null, paymentStatus: "PENDING", services: [svc], ...extra });

// Noviembre 2026 en Chihuahua, con citas en las orillas del mes
const FIXTURE: Appt[] = [
  // octubre, de noche: no cuenta (precio distinto para que una orilla no compense la otra)
  appt("a1", chihuahuaToUTC(2026, 10, 31, 19, 0), { finalPrice: 300 }),
  appt("a2", chihuahuaToUTC(2026, 11, 1, 10, 0), { paymentMethod: "CASH", paymentStatus: "PAID" }),
  appt("a3", chihuahuaToUTC(2026, 11, 15, 12, 0), { paymentMethod: "TRANSFER", paymentStatus: "PAID" }),
  appt("a4", chihuahuaToUTC(2026, 11, 30, 18, 0)), // el caso real: en UTC ya es 1 de diciembre
  appt("a5", chihuahuaToUTC(2026, 12, 1, 9, 0)), // diciembre: no cuenta
  appt("a6", chihuahuaToUTC(2026, 11, 20, 12, 0), { status: "CANCELLED" }),
];

// Simula la base: respeta el rango de fechas y el estado que pide cada ruta
function findMany({ where }: { where: { date: { gte: Date; lt?: Date; lte?: Date }; status?: string } }) {
  return Promise.resolve(
    FIXTURE.filter((a) =>
      a.date >= where.date.gte &&
      (where.date.lt ? a.date < where.date.lt : a.date <= where.date.lte!) &&
      (!where.status || a.status === where.status),
    ),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(chihuahuaToUTC(2026, 11, 29, 16, 30));
  sessionMock.mockResolvedValue({ user: { id: "user-tania", email: "tania@test", name: "Tania", studioId: STUDIO_ID } });
  prismaMock.studio.findUnique.mockResolvedValue(STUDIO);
  prismaMock.user.findUnique.mockResolvedValue({ studioId: STUDIO_ID, email: "tania@test", name: "Tania", mustChangePassword: false, passwordChangedAt: null });
  prismaMock.appointment.findMany.mockImplementation(findMany);
});
afterEach(() => vi.useRealTimers());

const get = async (handler: (r: Request) => Promise<Response>, url: string) => (await handler(new Request(url))).json();

describe("Inicio e Ingresos cuentan el mismo periodo", () => {
  it("el mes da el mismo total en las dos pantallas e incluye la cita del 30 a las 6 pm", async () => {
    const m = await get(metrics, "http://test/api/admin/metrics?period=month");
    const r = await get(revenue, "http://test/api/admin/revenue?period=month");
    // Dos cobradas ($1000) y la del 30 a las 6 pm, que aún no pasa ($500)
    expect(r.summary.expectedTotal).toBe(1500);
    expect(m.collected).toBe(1000);
    expect(r.summary.collectedTotal).toBe(1000);
    expect(m.upcoming).toBe(500);
    expect(r.summary.upcoming).toBe(500);
    expect(m.due).toBe(r.summary.due);
    expect(m.totalConfirmed).toBe(3);
    expect(m.totalCancelled).toBe(1);
  });

  it("la semana también coincide", async () => {
    const m = await get(metrics, "http://test/api/admin/metrics?period=week");
    const r = await get(revenue, "http://test/api/admin/revenue?period=week");
    expect(m.collected).toBe(r.summary.collectedTotal);
    expect(m.due).toBe(r.summary.due);
    expect(m.upcoming).toBe(r.summary.upcoming);
  });

  it("una cita que ya pasó sin pago queda por cobrar, con nombre y hora para encontrarla", async () => {
    vi.setSystemTime(chihuahuaToUTC(2026, 12, 1, 8, 0));
    const r = await get(revenue, "http://test/api/admin/revenue?period=month&offset=-1");
    expect(r.summary.due).toBe(500);
    const due = r.entries.find((e: { state: string }) => e.state === "DUE");
    expect(due).toMatchObject({ id: "a4", date: "2026-11-30", time: "18:00", clientName: "Clienta a4", outstanding: 500 });
  });

  it("piden a la base exactamente el mismo rango", async () => {
    await get(metrics, "http://test/api/admin/metrics?period=month");
    await get(revenue, "http://test/api/admin/revenue?period=month");
    const [a, b] = prismaMock.appointment.findMany.mock.calls.map(([q]) => q.where.date);
    expect(a).toEqual(b);
    expect(a.gte.toISOString()).toBe("2026-11-01T06:00:00.000Z");
    expect(a.lt.toISOString()).toBe("2026-12-01T06:00:00.000Z");
  });
});
