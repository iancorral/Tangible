import { NextResponse } from "next/server";
import { z } from "zod";
import { confirmRequest, rejectRequest } from "@/lib/booking-requests.server";
import { requireStudio } from "@/lib/tenant";

const patchSchema = z.object({ action: z.enum(["confirm", "reject"]) });

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStudio();
  if (!ctx) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { id } = await params;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!/^[a-f\d]{24}$/i.test(id) || !parsed.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }

  try {
    const run = parsed.data.action === "confirm" ? confirmRequest : rejectRequest;
    const result = await run(ctx.studioId, id);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Contestar solicitud:", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
