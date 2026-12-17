import { NextResponse } from "next/server";
import { addMinutes, isBefore } from "date-fns";
import { z } from "zod";
import { chihuahuaToUTC, minutesToLabel, CHIHUAHUA_UTC_OFFSET } from "@/lib/timezone";
import {
  BOOKING_LEAD_MINUTES, getPublicBusyIntervals, isBeyondHorizon, overlapsAny, resolveDayWindow, SLOT_STEP_MINUTES,
} from "@/lib/availability";
import { getPublicStudio } from "@/lib/tenant";

export const dynamic = "force-dynamic";

const availabilitySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  duration: z.number().int().min(15).max(480),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const dateParam = searchParams.get("date");
  const durationParam = searchParams.get("duration");

  const validation = availabilitySchema.safeParse({
    date: dateParam,
    duration: durationParam ? parseInt(durationParam) : undefined,
  });

  if (!validation.success) {
    return NextResponse.json({ error: "Parámetros inválidos" }, { status: 400 });
  }

  const { date, duration } = validation.data;
  const [year, month, day] = date.split("-").map(Number);
  if (isBeyondHorizon(year, month, day)) return NextResponse.json([]);

  try {
    const dayStart = chihuahuaToUTC(year, month, day, 0, 0);
    const dayEnd = chihuahuaToUTC(year, month, day + 1, 0, 0);

    const studio = await getPublicStudio();
    if (!studio) return NextResponse.json([]);

    const window = await resolveDayWindow(studio.id, year, month, day);
    if (window.closed) return NextResponse.json([]);
    const { startMinutes, endMinutes } = window;

    const now = new Date();
    const chihuahuaNow = new Date(now.getTime() - CHIHUAHUA_UTC_OFFSET * 3600000);
    const isToday =
      chihuahuaNow.getUTCFullYear() === year &&
      chihuahuaNow.getUTCMonth() === month - 1 &&
      chihuahuaNow.getUTCDate() === day;

    // Ruta pública: sin excluir citas (eso dejaba adivinar a qué hora es cada una).
    const busy = await getPublicBusyIntervals(studio.id, dayStart, dayEnd);
    const slots: string[] = [];
    let currentMinutes = startMinutes;

    while (currentMinutes + duration <= endMinutes) {
      const slotStart = chihuahuaToUTC(year, month, day, Math.floor(currentMinutes / 60), currentMinutes % 60);
      const slotEnd = addMinutes(slotStart, duration);

      if (isToday) {
        if (isBefore(slotStart, addMinutes(now, BOOKING_LEAD_MINUTES))) {
          currentMinutes += SLOT_STEP_MINUTES;
          continue;
        }
      }

      if (!overlapsAny(slotStart, slotEnd, busy)) {
        slots.push(minutesToLabel(currentMinutes));
      }

      currentMinutes += SLOT_STEP_MINUTES;
    }

    return NextResponse.json(slots);
  } catch {
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
