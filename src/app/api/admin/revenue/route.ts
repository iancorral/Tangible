import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStudio } from "@/lib/tenant";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { CHIHUAHUA_UTC_OFFSET } from "@/lib/timezone";
import { chihuahuaPeriodRange } from "@/lib/periods";
import {
  MONETARY_BUCKETS,
  RevenueBucket,
  getAppointmentAmount,
  getRevenueBucket,
} from "@/lib/pricing";

export async function GET(req: Request) {
  const ctx = await requireStudio();
  if (!ctx) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { studioId } = ctx;

  const { searchParams } = new URL(req.url);
  const period = searchParams.get("period") === "month" ? "month" : "week";
  const rawOffset = parseInt(searchParams.get("offset") ?? "0", 10);
  const offset = Number.isFinite(rawOffset) ? Math.min(rawOffset, 0) : 0;

  const { start, end, anchor } = chihuahuaPeriodRange(period, offset);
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
    const amount = getAppointmentAmount(app);

    // Convert UTC stored date to Chihuahua local date string
    const localDate = new Date(app.date.getTime() - CHIHUAHUA_UTC_OFFSET * 3600000);
    const dateStr = `${localDate.getUTCFullYear()}-${String(localDate.getUTCMonth() + 1).padStart(2, "0")}-${String(localDate.getUTCDate()).padStart(2, "0")}`;
    const dateLabel = format(new Date(dateStr + "T12:00:00"), "EEE d MMM", { locale: es });

    return {
      id: app.id,
      date: dateStr,
      dateLabel,
      bucket: getRevenueBucket(amount, app.paymentMethod),
      paymentStatus: app.paymentStatus,
      amount,
    };
  });

  const summary = entries.reduce(
    (acc, entry) => {
      acc[entry.bucket] += entry.amount;
      return acc;
    },
    { CASH: 0, TRANSFER: 0, CARD: 0, PENDING: 0, FREE: 0 } as Record<RevenueBucket, number>
  );

  // Free appointments are excluded from revenue by construction (they are worth
  // $0), so the grand total only walks the monetary buckets.
  const grandTotal = MONETARY_BUCKETS.reduce((total, bucket) => total + summary[bucket], 0);
  const freeCount = entries.filter((entry) => entry.bucket === "FREE").length;

  return NextResponse.json({
    period,
    offset,
    periodLabel,
    entries,
    summary,
    grandTotal,
    // Appointments actually held in the period: cancelled ones are filtered out
    // by the query above, free ones are included.
    completedCount: entries.length,
    freeCount,
  });
}
