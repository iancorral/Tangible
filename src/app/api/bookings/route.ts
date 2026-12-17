import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { addMinutes } from 'date-fns';
import { z } from 'zod';
import { isSlotBookable } from '@/lib/availability';
import { resolveCustomerId } from '@/lib/customers';
import { getPublicStudio } from '@/lib/tenant';
import { personNameSchema, phoneSchema } from '@/lib/validation';
import { allowAttempt, clientIp, RATE_RULES, releaseAttempt } from '@/lib/rate-limit';

const bookingSchema = z.object({
  clientName: personNameSchema,
  clientPhone: phoneSchema,
  serviceIds: z
    .array(z.string().regex(/^[a-f\d]{24}$/i, "ID inválido"))
    .min(1)
    .max(10),
  date: z.string().datetime(),
  notes: z
    .string()
    .max(500)
    .transform(val => val.replace(/[<>"'`]/g, ""))
    .optional(),
  website_url: z.string().optional().or(z.literal('')),
});

const TOO_MANY = "Ya recibimos varias solicitudes. Escríbenos por WhatsApp para apartar tu cita.";

export async function POST(req: Request) {
  try {
    // Sin límite, cualquiera podría llenar la agenda del estudio con citas falsas.
    if (!(await allowAttempt(RATE_RULES.bookingIp, clientIp(req)))) {
      return NextResponse.json({ error: TOO_MANY }, { status: 429 });
    }

    const body = await req.json();

    if (typeof body?.website_url === "string" && body.website_url.length > 0) {
      console.warn("Bot detectado y bloqueado.");
      return NextResponse.json({ message: "Procesado" }, { status: 200 }); 
    }

    const validation = bookingSchema.safeParse(body);

    if (!validation.success) {
      // The first problem, in words the client can act on — not the schema.
      return NextResponse.json(
        { error: validation.error.issues[0]?.message ?? "Revisa tus datos" },
        { status: 400 }
      );
    }

    const { serviceIds, date, clientName, clientPhone } = validation.data;

    // Las reservas públicas siempre son del estudio dueño del sitio (Tangible).
    const studio = await getPublicStudio();
    if (!studio) {
      return NextResponse.json({ error: "Las reservas en línea no están disponibles" }, { status: 503 });
    }
    const studioId = studio.id;

    const services = await prisma.service.findMany({
      where: { id: { in: serviceIds }, studioId, isActive: true }
    });

    // Todos los servicios pedidos deben existir, estar activos y ser de este estudio.
    if (services.length !== new Set(serviceIds).size) {
      return NextResponse.json({ error: "Servicios no encontrados" }, { status: 404 });
    }

    const totalDuration = services.reduce((acc, service) => acc + service.duration, 0);
    const startDate = new Date(date);
    const endDate = addMinutes(startDate, totalDuration);

    // Authoritative server-side availability check. The availability grid is only
    // advisory; never trust the client to have picked a valid, free slot.
    const slotCheck = await isSlotBookable(studioId, startDate, totalDuration);
    if (!slotCheck.ok) {
      return NextResponse.json({ error: slotCheck.reason }, { status: 409 });
    }

    // Por teléfono cuentan las citas creadas: se aparta el lugar justo antes de
    // crearla y se regresa si algo falla.
    const now = Date.now();
    if (!(await allowAttempt(RATE_RULES.bookingPhone, clientPhone, now))) {
      return NextResponse.json({ error: TOO_MANY }, { status: 429 });
    }

    try {
      const customerId = await resolveCustomerId(studioId, clientName, clientPhone);
      const appointment = await prisma.appointment.create({
        data: {
          studioId,
          date: startDate,
          endDate: endDate,
          clientName,
          clientPhone,
          customerId,
          status: 'CONFIRMED',
          services: {
            connect: serviceIds.map((id) => ({ id }))
          }
        }
      });
      // La respuesta no lleva datos internos.
      return NextResponse.json({ ok: true, id: appointment.id }, { status: 201 });
    } catch (error) {
      await releaseAttempt(RATE_RULES.bookingPhone, clientPhone, now);
      throw error;
    }

  } catch (error) {
    console.error("Error crítico:", error);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}