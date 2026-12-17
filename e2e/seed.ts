// Datos de prueba para las pruebas de recorrido (e2e). Solo corre contra la base
// temporal que levanta scripts/e2e.mjs; se niega a escribir en cualquier otra.
// Nombres y teléfonos son inventados (lada 614 con 555, que no existe).

import bcrypt from "bcryptjs";
import { PrismaClient, type Service } from "@prisma/client";
import { chihuahuaToUTC, getChihuahuaParts } from "../src/lib/timezone";
import { E2E_TARGETS, E2E_USER } from "./constants";

const url = process.env.DATABASE_URL ?? "";
if (!/^mongodb:\/\/127\.0\.0\.1:\d+\//.test(url)) {
  throw new Error("El seed de e2e solo corre contra la base local temporal (127.0.0.1).");
}

const prisma = new PrismaClient();

const SERVICES: [category: string, name: string, minutes: number, price: number][] = [
  ["Uñas", "Gel semipermanente (shellac)", 60, 300],
  ["Uñas", "Baño de gel Rubber", 60, 470],
  ["Uñas", "Uñas Softgel", 90, 500],
  ["Uñas", "Baño de polygel o acrílico", 60, 500],
  ["Uñas", "Retoque acrílico o polygel", 60, 500],
  ["Uñas", "Uñas de tip acrílico o polygel", 120, 550],
  ["Uñas", "Estructura híbrida", 90, 600],
  ["Uñas", "Uñas esculturales", 120, 600],
  ["Manicura y Pedicura", "Manicura o pedicura rusa", 60, 250],
  ["Manicura y Pedicura", "Acripie en pulgares + shellac", 60, 350],
  ["Manicura y Pedicura", "Pedicura completo + shellac", 90, 600],
  ["Maquillaje y Peinado", "Peinado recogido", 60, 700],
  ["Maquillaje y Peinado", "Maquillaje social", 60, 1200],
  ["Maquillaje y Peinado", "Maquillaje de novia o XV", 90, 1700],
  ["Cejas", "Laminado de cejas", 45, 200],
  ["Extras", "Retiro shellac", 20, 100],
];

const CUSTOMERS: [name: string, phone: string][] = [
  ["Mariana López", "6145550101"],
  ["Daniela Ruiz", "6145550102"],
  ["Sofía Hernández", "6145550103"],
  ["Valeria Chávez", "6145550104"],
  ["Fernanda Ortiz", "6145550105"],
  ["Ximena Torres", "6145550106"],
  ["Regina Márquez", "6145550107"],
  ["Paola Domínguez", "6145550108"],
];

/** Fecha en Chihuahua desplazada `offset` días desde hoy, a la hora dada. */
function at(offset: number, hour: number, minute = 0): Date {
  const today = getChihuahuaParts(new Date());
  const base = new Date(Date.UTC(today.year, today.month - 1, today.day + offset));
  return chihuahuaToUTC(base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate(), hour, minute);
}

async function main() {
  const tangible = await prisma.studio.create({
    data: {
      slug: "tangible",
      name: "Tangible Nails & Art Studio",
      shortName: "Tangible",
      logoPath: null,
      features: { rewards: true, publicBooking: true },
    },
  });
  // Segundo estudio sin datos: mantiene el escenario multi-estudio real.
  await prisma.studio.create({
    data: {
      slug: "iloveme",
      name: "iLoveMe Beauty Salon",
      shortName: "iLoveMe",
      logoPath: "/studios/iloveme/logo.png",
      features: { rewards: false, publicBooking: false },
    },
  });
  const studioId = tangible.id;

  for (const user of [E2E_USER, ...Object.values(E2E_TARGETS)]) {
    await prisma.user.create({
      data: {
        studioId,
        email: user.email,
        name: user.name,
        password: await bcrypt.hash(user.password, 10),
        mustChangePassword: false,
      },
    });
  }

  // Uno por uno: todos a la vez quedaban en orden distinto en cada corrida.
  const services: Service[] = [];
  for (const [category, name, duration, price] of SERVICES) {
    services.push(await prisma.service.create({ data: { studioId, category, name, duration, price } }));
  }
  const svc = (name: string) => {
    const found = services.find((s) => s.name === name);
    if (!found) throw new Error(`Servicio no sembrado: ${name}`);
    return found;
  };

  // Lunes a sábado de 10 a 19; domingo libre.
  for (let day = 0; day < 7; day++) {
    await prisma.workSchedule.create({
      data: { studioId, dayOfWeek: day, startTime: "10:00", endTime: "19:00", isDayOff: day === 0 },
    });
  }

  await prisma.rewardProgram.create({
    data: { studioId, isActive: true, stampsRequired: 5, rewardType: "PERCENT_DISCOUNT", rewardValue: 50, maxRewardValue: 600, rewardLabel: "50% en tu próximo servicio" },
  });

  const customers = await Promise.all(
    CUSTOMERS.map(([name, phone], i) =>
      prisma.customer.create({ data: { studioId, name, phone, joinedAt: i < 3 ? at(-60, 12) : null } }),
    ),
  );

  type Seed = {
    customer: number | null;
    name?: string;
    day: number;
    hour: number;
    minute?: number;
    services: string[];
    payment?: "PAID" | "PARTIAL";
    method?: "CASH" | "CARD" | "TRANSFER";
    deposit?: number;
    status?: "CONFIRMED" | "CANCELLED";
    byAdmin?: boolean;
    notes?: string;
  };
  const APPOINTMENTS: Seed[] = [
    // Semanas pasadas, pagadas: alimentan ingresos, historial y sellos.
    ...[-28, -21, -14, -7].map((d): Seed => ({ customer: 0, day: d, hour: 11, services: ["Baño de gel Rubber"], payment: "PAID", method: "CASH" })),
    { customer: 1, day: -20, hour: 13, services: ["Uñas Softgel"], payment: "PAID", method: "TRANSFER" },
    { customer: 1, day: -6, hour: 16, services: ["Uñas esculturales"], payment: "PAID", method: "CARD" },
    { customer: 2, day: -9, hour: 12, services: ["Maquillaje social", "Peinado recogido"], payment: "PAID", method: "CASH" },
    { customer: 3, day: -3, hour: 10, services: ["Manicura o pedicura rusa"], payment: "PAID", method: "CASH" },
    { customer: 4, day: -2, hour: 15, services: ["Gel semipermanente (shellac)"], status: "CANCELLED" },
    // Ayer, sin pago registrado: siempre aparece "por cobrar" en Ingresos.
    { customer: 4, day: -1, hour: 13, services: ["Uñas Softgel"] },
    // Hoy: una pagada, una con anticipo, una pendiente, una de mostrador sin teléfono.
    { customer: 2, day: 0, hour: 10, services: ["Gel semipermanente (shellac)"], payment: "PAID", method: "CARD" },
    { customer: 0, day: 0, hour: 12, services: ["Retoque acrílico o polygel"], payment: "PARTIAL", method: "TRANSFER", deposit: 200, notes: "Quiere el mismo diseño de la vez pasada" },
    { customer: 5, day: 0, hour: 14, minute: 30, services: ["Uñas de tip acrílico o polygel"] },
    { customer: null, name: "Clienta de mostrador", day: 0, hour: 17, services: ["Laminado de cejas"], byAdmin: true },
    // Próximos días.
    { customer: 6, day: 1, hour: 11, services: ["Estructura híbrida"] },
    { customer: 7, day: 1, hour: 15, services: ["Pedicura completo + shellac"] },
    { customer: 3, day: 2, hour: 12, services: ["Maquillaje de novia o XV"], byAdmin: true },
    { customer: 1, day: 4, hour: 10, minute: 30, services: ["Baño de polygel o acrílico"] },
  ];

  const created = [];
  for (const a of APPOINTMENTS) {
    const list = a.services.map(svc);
    const minutes = list.reduce((sum, s) => sum + s.duration, 0);
    const price = list.reduce((sum, s) => sum + s.price, 0);
    const start = at(a.day, a.hour, a.minute ?? 0);
    const customer = a.customer === null ? null : customers[a.customer];
    const appointment = await prisma.appointment.create({
      data: {
        studioId,
        date: start,
        endDate: new Date(start.getTime() + minutes * 60000),
        clientName: customer?.name ?? a.name ?? "Clienta",
        clientPhone: customer?.phone ?? null,
        customerId: customer?.id ?? null,
        status: a.status ?? "CONFIRMED",
        paymentStatus: a.payment ?? "PENDING",
        paymentMethod: a.method ?? null,
        depositPaid: Boolean(a.deposit),
        depositAmount: a.deposit ?? null,
        finalPrice: a.payment === "PAID" ? price : null,
        adminNotes: a.notes ?? null,
        createdByAdmin: a.byAdmin ?? false,
        services: { connect: list.map((s) => ({ id: s.id })) },
      },
    });
    created.push({ seed: a, appointment });
  }

  // Un sello por cada cita pagada de una clienta con tarjeta activada.
  for (const { seed, appointment } of created) {
    if (seed.payment !== "PAID" || seed.customer === null || seed.customer > 2) continue;
    await prisma.stamp.create({
      data: {
        studioId,
        customerId: customers[seed.customer].id,
        dedupeKey: `appt:${appointment.id}`,
        source: "APPOINTMENT",
        appointmentId: appointment.id,
        earnedAt: appointment.date,
        createdBy: "seed",
      },
    });
  }

  await prisma.note.create({
    data: {
      studioId, title: "Compras", color: "BLUSH", pinned: true, createdBy: E2E_USER.email,
      items: [
        { id: "i1", text: "Acetona", done: false },
        { id: "i2", text: "Tips almendra", done: true },
        { id: "i3", text: "Top coat mate", done: false },
      ],
    },
  });
  await prisma.note.create({
    data: { studioId, title: "Fisio", body: "Terapia de espalda", color: "SKY", createdBy: E2E_USER.email, startAt: at(3, 9), endAt: at(3, 10), blocksSchedule: true },
  });
  // Ya pasó: en el tablero debe ir al final, en "ya pasaron".
  await prisma.note.create({
    data: { studioId, title: "Tianguis", body: "Comprar flores secas", color: "SAGE", createdBy: E2E_USER.email, startAt: at(-2, 9), endAt: at(-2, 11) },
  });
  await prisma.note.create({
    data: { studioId, title: "Ideas", body: "Probar diseño de flores secas para primavera.", color: "SAGE", createdBy: E2E_USER.email },
  });

  await prisma.blockedDate.create({ data: { studioId, date: at(9, 12), reason: "Curso de capacitación" } });

  console.log(`Seed e2e listo: ${services.length} servicios, ${customers.length} clientas, ${created.length} citas.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
