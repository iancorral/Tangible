import { beforeEach, describe, expect, it, vi } from "vitest";

const getPublicStudio = vi.hoisted(() => vi.fn());
const prismaMock = vi.hoisted(() => ({ service: { findMany: vi.fn() } }));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/tenant", () => ({ getPublicStudio }));

import { GET } from "./route";

const PUBLIC_FIELDS = ["category", "description", "duration", "id", "name", "price"];

beforeEach(() => {
  vi.clearAllMocks();
  getPublicStudio.mockResolvedValue({ id: "6a00000000000000000000aa" });
  prismaMock.service.findMany.mockResolvedValue([]);
});

describe("GET /api/services (público)", () => {
  it("pide a la base solo los campos que pinta el sitio", async () => {
    await GET();
    const { select, where } = prismaMock.service.findMany.mock.calls[0][0];
    expect(where).toEqual({ studioId: "6a00000000000000000000aa", isActive: true });
    // Sin appointmentIDs ni studioId: el catálogo es público.
    expect(Object.keys(select).sort()).toEqual(PUBLIC_FIELDS);
  });

  it("sin estudio público responde lista vacía", async () => {
    getPublicStudio.mockResolvedValue(null);
    const res = await GET();
    expect(await res.json()).toEqual([]);
    expect(prismaMock.service.findMany).not.toHaveBeenCalled();
  });
});
