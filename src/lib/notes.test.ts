import { describe, expect, it } from "vitest";
import { arrangeBoard, formatNoteTime, isNoteEmpty, isNotePast, noteInputSchema, resolveSchedule, toScheduleInput, type NoteDTO } from "./notes";

const asDto = (s: ReturnType<typeof resolveSchedule>) => ({
  startAt: s.startAt?.toISOString() ?? null,
  endAt: s.endAt?.toISOString() ?? null,
  allDay: s.allDay,
  blocksSchedule: s.blocksSchedule,
});

describe("resolveSchedule", () => {
  it("hora sin fin dura una hora, en hora de Chihuahua (UTC-6)", () => {
    const r = resolveSchedule({ date: "2026-09-24", startTime: "16:00", endTime: null, blocksSchedule: true });
    expect(r.startAt?.toISOString()).toBe("2026-09-24T22:00:00.000Z");
    expect(r.endAt?.toISOString()).toBe("2026-09-24T23:00:00.000Z");
  });

  it("todo el día va de medianoche a medianoche, cruzando de mes", () => {
    const r = resolveSchedule({ date: "2026-09-30", startTime: null, endTime: null, blocksSchedule: false });
    expect(r.startAt?.toISOString()).toBe("2026-09-30T06:00:00.000Z");
    expect(r.endAt?.toISOString()).toBe("2026-10-01T06:00:00.000Z");
    expect(r.allDay).toBe(true);
  });

  it("sin fecha nunca aparta horario", () => {
    expect(resolveSchedule(null)).toEqual({ startAt: null, endAt: null, allDay: false, blocksSchedule: false });
  });

  it.each([
    { date: "2026-12-05", startTime: "09:15", endTime: "10:45", blocksSchedule: true },
    { date: "2026-12-05", startTime: null, endTime: null, blocksSchedule: false },
  ])("ida y vuelta para el editor: %j", (input) => {
    expect(toScheduleInput(asDto(resolveSchedule(input)))).toEqual(input);
  });

  it("formatea la hora", () => {
    const s = asDto(resolveSchedule({ date: "2026-12-05", startTime: "09:15", endTime: "10:45", blocksSchedule: false }));
    expect(formatNoteTime(s)).toBe("09:15–10:45");
    expect(formatNoteTime({ ...s, allDay: true })).toBe("Todo el día");
  });
});

describe("noteInputSchema", () => {
  it.each([
    [{ color: "bg-red-500" }, "color fuera de la paleta"],
    [{ title: "x".repeat(121) }, "título largo"],
    [{ body: "x".repeat(5001) }, "texto largo"],
    [{ items: Array.from({ length: 51 }, (_, i) => ({ id: `i${i}`, text: "a", done: false })) }, "demasiados pendientes"],
    [{ schedule: { date: "2026-09-24", startTime: "16:00", endTime: "15:00", blocksSchedule: false } }, "fin antes de inicio"],
    [{ schedule: { date: "2026-09-24", startTime: null, endTime: "15:00", blocksSchedule: false } }, "fin sin inicio"],
    [{ schedule: { date: "24/09/2026", startTime: null, endTime: null, blocksSchedule: false } }, "fecha mal formada"],
    [{ pinned: "true" }, "tipo incorrecto"],
  ] as [unknown, string][])("rechaza %j (%s)", (input) => {
    expect(noteInputSchema.safeParse(input).success).toBe(false);
  });

  it("descarta campos que el cliente no debe controlar", () => {
    const parsed = noteInputSchema.parse({ title: " Fisio ", createdBy: "otra", id: "x" });
    expect(parsed).toEqual({ title: "Fisio" });
  });

  it("detecta notas vacías", () => {
    expect(isNoteEmpty({ title: " ", body: "\n", items: [{ text: " " }] })).toBe(true);
    expect(isNoteEmpty({ title: "", body: "", items: [{ text: "leche" }] })).toBe(false);
  });
});

describe("arrangeBoard", () => {
  const now = new Date("2026-12-07T18:00:00.000Z"); // 12:00 en Chihuahua
  const note = (id: string, extra: Partial<NoteDTO> = {}): NoteDTO => ({
    id, title: id, body: "", items: [], color: "CREAM", pinned: false, archived: false,
    startAt: null, endAt: null, allDay: false, blocksSchedule: false,
    createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
    ...extra,
  } as NoteDTO);

  it("fijadas, luego por fecha próxima, luego sin fecha; las pasadas al final", () => {
    const board = arrangeBoard([
      note("sin fecha vieja", { updatedAt: "2026-11-01T00:00:00.000Z" }),
      note("fisio el jueves", { startAt: "2026-12-10T15:00:00.000Z", endAt: "2026-12-10T16:00:00.000Z" }),
      note("tianguis ayer", { startAt: "2026-12-06T16:00:00.000Z", endAt: "2026-12-06T17:00:00.000Z" }),
      note("compras", { pinned: true }),
      note("curso mañana", { startAt: "2026-12-08T16:00:00.000Z", endAt: "2026-12-08T17:00:00.000Z" }),
      note("sin fecha nueva", { updatedAt: "2026-12-05T00:00:00.000Z" }),
      note("fijada que ya pasó", { pinned: true, startAt: "2026-12-01T16:00:00.000Z", endAt: "2026-12-01T17:00:00.000Z" }),
    ], now);
    expect(board.pinned.map((n) => n.id)).toEqual(["compras"]);
    expect(board.others.map((n) => n.id)).toEqual(["curso mañana", "fisio el jueves", "sin fecha nueva", "sin fecha vieja"]);
    expect(board.past.map((n) => n.id)).toEqual(["tianguis ayer", "fijada que ya pasó"]);
  });

  it("una nota de todo el día sigue vigente hasta la medianoche", () => {
    const today = resolveSchedule({ date: "2026-12-07", startTime: null, endTime: null, blocksSchedule: false });
    const dto = { startAt: today.startAt!.toISOString(), endAt: today.endAt!.toISOString() };
    expect(isNotePast(dto, now)).toBe(false);
    expect(isNotePast(dto, new Date("2026-12-08T06:00:00.000Z"))).toBe(true);
  });
});
