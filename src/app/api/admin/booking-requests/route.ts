import { NextResponse } from "next/server";
import { listOpenRequests } from "@/lib/booking-requests.server";
import { requireStudio } from "@/lib/tenant";

/** Solicitudes del sitio que esperan respuesta. */
export async function GET() {
  const ctx = await requireStudio();
  if (!ctx) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  try {
    return NextResponse.json(await listOpenRequests(ctx.studioId));
  } catch (error) {
    console.error("Solicitudes:", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
