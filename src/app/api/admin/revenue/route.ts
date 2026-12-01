import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStudio } from "@/lib/tenant";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { chihuahuaDateKey, formatChihuahuaTime } from "@/lib/timezone";
import { chihuahuaPeriodRange } from "@/lib/periods";
import { splitAppointment, summarize } from "@/lib/revenue";

export async function GET(req: Request) {
  const ctx = await requireStudio();
  if (!ctx) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { studioId } = ctx;

  const { searchParams } = new URL(req.url);
  const period = searchParams.get("period") === "month" ? "month" : "week";
  const rawOffset = parseInt(searchParams.get("offset") ?? "0", 10);
  const offset = Number.isFinite(rawOffset) ? Math.min(rawOffset, 0) : 0;

  const now = new Date();
  const { start, end, anchor } = chihuahuaPeriodRange(period, offset, now);
  const sunday = new Date(anchor.getTime() + 6 * 86_400_000);
  const periodLabel =
    period === "month"
      ? format(anchor, "MMMM yyyy", { locale: es })
      : `${format(anchor, "d MMM", { locale: es })} – ${format(sunday, "d MMM", { locale: es })}`;

  const appointments = await prisma.appointment.findMany({
    where: {
      studioId,
      status: "CONFIRMED",
      date: { gte: start, lt: end },
    },
    include: { services: true },
    orderBy: { date: "asc" },
  });

  const entries = appointments.map((app) => {
    const dateKey = chihuahuaDateKey(app.date);
    return {
      id: app.id,
      date: dateKey,
      dateLabel: format(new Date(dateKey + "T12:00:00"), "EEE d MMM", { locale: es }),
      time: formatChihuahuaTime(app.date),
      // Para reconocer de quién es la cita que falta cobrar
      clientName: app.clientName,
      services: app.services.map((s) => s.name),
      ...splitAppointment(app, now),
    };
  });

  return NextResponse.json({
    period,
    offset,
    periodLabel,
    entries,
    summary: summarize(entries),
    // Appointments actually held in the period: cancelled ones are filtered out
    // by the query above, free ones are included.
    completedCount: entries.length,
  });
}
