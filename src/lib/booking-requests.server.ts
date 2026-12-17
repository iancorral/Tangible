/**
 * Solicitudes de cita del sitio público. Viven aparte de las citas a propósito:
 * hasta que la dueña confirma no hay cita, ni clienta, ni ingreso, ni sello, así
 * que una solicitud falsa no ensucia nada y su horario se libera solo.
 */
import { addMinutes } from "date-fns";
import { prisma } from "@/lib/prisma";
import { BUFFER_AFTER_APPOINTMENT, hasConfirmedCollision, overlapsAny } from "@/lib/availability";
import { requestExpiry, type BookingRequestDTO } from "@/lib/booking-requests";
import { resolveCustomerId } from "@/lib/customers";

const RETENTION_DAYS = 30;
const ANSWERED = "Esta solicitud ya se había contestado.";

type Outcome = { ok: true } | { ok: false; status: 404 | 409; error: string };

const fail = (status: 404 | 409, error: string): Outcome => ({ ok: false, status, error });

/** Ya hay una solicitud sin contestar con ese teléfono. */
export async function hasLiveRequest(studioId: string, clientPhone: string, now = new Date()): Promise<boolean> {
  const count = await prisma.bookingRequest.count({
    where: { studioId, clientPhone, status: "PENDING", expiresAt: { gt: now } },
  });
  return count > 0;
}

export async function createBookingRequest(
  studioId: string,
  data: { date: Date; endDate: Date; clientName: string; clientPhone: string; serviceIds: string[] },
  now = new Date()
): Promise<void> {
  await prisma.bookingRequest.create({
    data: { studioId, ...data, expiresAt: requestExpiry(data.date, now) },
  });

  // Datos personales de solicitudes viejas: no hay razón para guardarlos.
  await prisma.bookingRequest
    .deleteMany({ where: { studioId, date: { lt: addMinutes(now, -RETENTION_DAYS * 24 * 60) } } })
    .catch((error) => console.error("Limpiar solicitudes viejas:", error));
}

/** Sin contestar y todavía por venir, incluidas las vencidas: la clienta pudo escribir tarde. */
export async function listOpenRequests(studioId: string, now = new Date()): Promise<BookingRequestDTO[]> {
  const requests = await prisma.bookingRequest.findMany({
    where: { studioId, status: "PENDING", date: { gt: now } },
    orderBy: { date: "asc" },
    take: 100,
  });
  if (requests.length === 0) return [];

  const [services, customers] = await Promise.all([
    prisma.service.findMany({
      where: { studioId, id: { in: [...new Set(requests.flatMap((r) => r.serviceIds))] } },
      select: { id: true, name: true },
    }),
    prisma.customer.findMany({
      where: { studioId, phone: { in: requests.map((r) => r.clientPhone) } },
      select: { phone: true },
    }),
  ]);
  const serviceNames = new Map(services.map((s) => [s.id, s.name]));
  const knownPhones = new Set(customers.map((c) => c.phone));

  return requests.map((r) => ({
    id: r.id,
    clientName: r.clientName,
    clientPhone: r.clientPhone,
    date: r.date.toISOString(),
    endDate: r.endDate.toISOString(),
    expiresAt: r.expiresAt.toISOString(),
    services: r.serviceIds.flatMap((id) => serviceNames.get(id) ?? []),
    knownClient: knownPhones.has(r.clientPhone),
  }));
}

/** Convierte la solicitud en cita. Dos toques seguidos no crean dos citas. */
export async function confirmRequest(studioId: string, id: string, now = new Date()): Promise<Outcome> {
  const request = await prisma.bookingRequest.findUnique({ where: { id, studioId } });
  if (!request) return fail(404, "Solicitud no encontrada");
  if (request.status === "CONFIRMED") return { ok: true };
  if (request.status !== "PENDING") return fail(409, "Esta solicitud ya se había rechazado.");
  if (request.date <= now) return fail(409, "La fecha de esta solicitud ya pasó.");

  // Pudo vencer y que el horario se ocupara mientras tanto.
  if (await hasConfirmedCollision(studioId, request.date, request.endDate)) {
    return fail(409, "Ese horario ya lo ocupa otra cita.");
  }
  const others = await prisma.bookingRequest.findMany({
    where: {
      studioId,
      id: { not: id },
      status: "PENDING",
      expiresAt: { gt: now },
      date: { lt: request.endDate },
      endDate: { gt: addMinutes(request.date, -BUFFER_AFTER_APPOINTMENT) },
    },
    select: { date: true, endDate: true, clientName: true },
  });
  const rival = others.find((o) =>
    overlapsAny(request.date, request.endDate, [
      { start: o.date.getTime(), end: addMinutes(o.endDate, BUFFER_AFTER_APPOINTMENT).getTime() },
    ])
  );
  if (rival) return fail(409, `Ese horario también lo pidió ${rival.clientName}. Contesta primero esa solicitud.`);

  const services = await prisma.service.findMany({
    where: { studioId, id: { in: request.serviceIds } },
    select: { id: true },
  });
  if (services.length === 0) return fail(409, "Los servicios de esta solicitud ya no existen.");

  // Quien logra el cambio de estado es quien crea la cita.
  const claimed = await prisma.bookingRequest.updateMany({
    where: { id, studioId, status: "PENDING" },
    data: { status: "CONFIRMED" },
  });
  if (claimed.count === 0) return fail(409, ANSWERED);

  try {
    await prisma.appointment.create({
      data: {
        studioId,
        date: request.date,
        endDate: request.endDate,
        clientName: request.clientName,
        clientPhone: request.clientPhone,
        customerId: await resolveCustomerId(studioId, request.clientName, request.clientPhone),
        status: "CONFIRMED",
        services: { connect: services },
      },
    });
    return { ok: true };
  } catch (error) {
    await prisma.bookingRequest.updateMany({ where: { id, studioId }, data: { status: "PENDING" } });
    throw error;
  }
}

export async function rejectRequest(studioId: string, id: string): Promise<Outcome> {
  const { count } = await prisma.bookingRequest.updateMany({
    where: { id, studioId, status: "PENDING" },
    data: { status: "REJECTED" },
  });
  return count > 0 ? { ok: true } : fail(409, ANSWERED);
}
