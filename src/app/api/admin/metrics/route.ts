import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStudio } from "@/lib/tenant";
import { chihuahuaPeriodRange } from "@/lib/periods";
import { splitAppointment, summarize } from "@/lib/revenue";

export async function GET(req: Request) {
  const ctx = await requireStudio();
  if (!ctx) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { studioId } = ctx;

  const { searchParams } = new URL(req.url);
  const period = searchParams.get("period") === "month" ? "month" : "week";

  // Mismo rango que la pantalla de Ingresos, en hora de Chihuahua.
  const { start, end } = chihuahuaPeriodRange(period);

  const appointments = await prisma.appointment.findMany({
    where: { studioId, date: { gte: start, lt: end } },
    include: { services: true },
  });

  const confirmed = appointments.filter((a) => a.status === "CONFIRMED");
  const cancelled = appointments.filter((a) => a.status === "CANCELLED");

  // Mismas cuentas que Ingresos: cobrado, por cobrar y lo que falta por venir.
  const money = summarize(confirmed.map((a) => splitAppointment(a, new Date())));
  // Free appointments count as appointments but contribute $0, so they are
  // excluded from the average ticket to avoid diluting it. The ticket is the
  // price of the visit, paid or not.
  const chargedCount = confirmed.length - money.freeCount;
  const avgTicket = chargedCount > 0 ? Math.round(money.expectedTotal / chargedCount) : 0;

  const serviceCount: Record<string, { name: string; count: number }> = {};
  confirmed.forEach((app) => {
    app.services.forEach((svc) => {
      if (!serviceCount[svc.id]) serviceCount[svc.id] = { name: svc.name, count: 0 };
      serviceCount[svc.id].count++;
    });
  });

  const topService = Object.values(serviceCount).sort((a, b) => b.count - a.count)[0] ?? null;

  const avgDuration =
    confirmed.length > 0
      ? Math.round(
          confirmed.reduce((acc, app) => {
            return acc + app.services.reduce((s, svc) => s + svc.duration, 0);
          }, 0) / confirmed.length
        )
      : 0;

  return NextResponse.json({
    period,
    totalConfirmed: confirmed.length,
    // Cancellations are still tracked; they just no longer own a KPI card.
    totalCancelled: cancelled.length,
    freeCount: money.freeCount,
    chargedCount,
    collected: money.collectedTotal,
    due: money.due,
    dueCount: money.dueCount,
    upcoming: money.upcoming,
    avgTicket,
    topService,
    avgDuration,
  });
}
