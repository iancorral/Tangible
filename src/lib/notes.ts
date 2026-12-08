import { z } from "zod";
import { chihuahuaToUTC, chihuahuaDateKey, formatChihuahuaTime } from "@/lib/timezone";

// Paleta de notas, derivada de los colores de Tangible en versión pastel para
// que el texto café siempre se lea bien. La base de datos guarda solo la clave;
// las clases viven aquí para que Tailwind las detecte y el cliente nunca pueda
// inyectar estilos arbitrarios.
// Papelitos de la maqueta H. Las claves no cambian para no tocar notas ya
// guardadas: HONEY ahora es lila y CLAY, mantequilla.
export const NOTE_COLORS = {
  CREAM: { label: "Papel",       card: "bg-paper",     swatch: "bg-paper" },
  BLUSH: { label: "Rosa",        card: "bg-[#FBE7E8]", swatch: "bg-[#F4C9CC]" },
  HONEY: { label: "Lila",        card: "bg-[#F1E9F9]", swatch: "bg-[#D7C1EC]" },
  SAGE:  { label: "Pistache",    card: "bg-[#EEF2DA]", swatch: "bg-[#DDE4B8]" },
  CLAY:  { label: "Mantequilla", card: "bg-[#FBF4CD]", swatch: "bg-[#F4E79A]" },
  SKY:   { label: "Cielo",       card: "bg-[#E5EDF8]", swatch: "bg-[#B5C8E6]" },
} as const;

export type NoteColor = keyof typeof NOTE_COLORS;
const COLOR_KEYS = Object.keys(NOTE_COLORS) as [NoteColor, ...NoteColor[]];

export const NOTE_LIMITS = {
  title: 120,
  body: 5000,
  items: 50,
  itemText: 200,
} as const;

// Sin hora de fin, una nota con hora ocupa una hora: lo típico de "fisio".
const DEFAULT_DURATION_MINUTES = 60;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const itemSchema = z.object({
  id: z.string().min(1).max(40),
  text: z.string().trim().max(NOTE_LIMITS.itemText),
  done: z.boolean(),
});

const scheduleSchema = z
  .object({
    date: z.string().regex(DATE_RE),
    startTime: z.string().regex(TIME_RE).nullable(),
    endTime: z.string().regex(TIME_RE).nullable(),
    blocksSchedule: z.boolean(),
  })
  .refine((s) => s.startTime !== null || s.endTime === null, {
    message: "Hora de fin sin hora de inicio",
  })
  .refine((s) => !s.startTime || !s.endTime || s.endTime > s.startTime, {
    message: "La hora de fin debe ser después del inicio",
  });

export type NoteScheduleInput = z.infer<typeof scheduleSchema>;

// Todos los campos son opcionales para que PATCH mande solo lo que cambió
// (fijar, archivar, palomear un pendiente). `schedule: null` quita la fecha.
export const noteInputSchema = z.object({
  title: z.string().trim().max(NOTE_LIMITS.title).optional(),
  body: z.string().max(NOTE_LIMITS.body).optional(),
  items: z.array(itemSchema).max(NOTE_LIMITS.items).optional(),
  color: z.enum(COLOR_KEYS).optional(),
  pinned: z.boolean().optional(),
  archived: z.boolean().optional(),
  schedule: scheduleSchema.nullable().optional(),
});

export type NoteInput = z.infer<typeof noteInputSchema>;

export type NoteItem = z.infer<typeof itemSchema>;

/** Forma en que la API entrega una nota al cliente. */
export type NoteDTO = {
  id: string;
  title: string;
  body: string;
  items: NoteItem[];
  color: NoteColor;
  pinned: boolean;
  archived: boolean;
  startAt: string | null;
  endAt: string | null;
  allDay: boolean;
  blocksSchedule: boolean;
  createdAt: string;
  updatedAt: string;
};

/** Convierte la fecha capturada (hora de Chihuahua) en el intervalo UTC que se guarda. */
export function resolveSchedule(schedule: NoteScheduleInput | null) {
  if (!schedule) {
    return { startAt: null, endAt: null, allDay: false, blocksSchedule: false };
  }

  const [y, m, d] = schedule.date.split("-").map(Number);

  if (!schedule.startTime) {
    return {
      startAt: chihuahuaToUTC(y, m, d, 0, 0),
      endAt: chihuahuaToUTC(y, m, d + 1, 0, 0),
      allDay: true,
      blocksSchedule: schedule.blocksSchedule,
    };
  }

  const [sh, sm] = schedule.startTime.split(":").map(Number);
  const startAt = chihuahuaToUTC(y, m, d, sh, sm);
  let endAt: Date;
  if (schedule.endTime) {
    const [eh, em] = schedule.endTime.split(":").map(Number);
    endAt = chihuahuaToUTC(y, m, d, eh, em);
  } else {
    endAt = new Date(startAt.getTime() + DEFAULT_DURATION_MINUTES * 60_000);
  }

  return { startAt, endAt, allDay: false, blocksSchedule: schedule.blocksSchedule };
}

/** Inverso de resolveSchedule, para precargar el editor. */
export function toScheduleInput(note: Pick<NoteDTO, "startAt" | "endAt" | "allDay" | "blocksSchedule">): NoteScheduleInput | null {
  if (!note.startAt) return null;
  const start = new Date(note.startAt);
  return {
    date: chihuahuaDateKey(start),
    startTime: note.allDay ? null : formatChihuahuaTime(start),
    endTime: note.allDay || !note.endAt ? null : formatChihuahuaTime(new Date(note.endAt)),
    blocksSchedule: note.blocksSchedule,
  };
}

/** Una nota sin título, texto ni pendientes no guarda nada útil. */
export function isNoteEmpty(note: { title: string; body: string; items: { text: string }[] }) {
  return !note.title.trim() && !note.body.trim() && !note.items.some((i) => i.text.trim());
}

const WEEKDAYS_SHORT = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "Hoy", "Mañana" o "jue 24 sep", siempre en hora de Chihuahua. */
export function formatNoteDay(startAt: string, now: Date = new Date()): string {
  const start = new Date(startAt);
  const key = chihuahuaDateKey(start);
  if (key === chihuahuaDateKey(now)) return "Hoy";
  if (key === chihuahuaDateKey(new Date(now.getTime() + 86_400_000))) return "Mañana";
  if (key === chihuahuaDateKey(new Date(now.getTime() - 86_400_000))) return "Ayer";
  const [y, m, d] = key.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WEEKDAYS_SHORT[weekday]} ${d} ${MONTHS_SHORT[m - 1]}`;
}

/** "16:00–17:00" o "Todo el día". */
export function formatNoteTime(note: Pick<NoteDTO, "startAt" | "endAt" | "allDay">): string {
  if (!note.startAt || note.allDay) return "Todo el día";
  const start = formatChihuahuaTime(new Date(note.startAt));
  return note.endAt ? `${start}–${formatChihuahuaTime(new Date(note.endAt))}` : start;
}

/** Una nota con fecha ya pasó cuando terminó (las de todo el día duran hasta medianoche). */
export function isNotePast(note: Pick<NoteDTO, "startAt" | "endAt">, now: Date = new Date()): boolean {
  const end = note.endAt ?? note.startAt;
  return end !== null && new Date(end).getTime() <= now.getTime();
}

/**
 * Orden del tablero de notas: arriba las fijadas, luego lo que viene por fecha
 * (lo más cercano primero) y después las notas sin fecha, de la más reciente a
 * la más vieja. Las que ya pasaron se separan para ir al final, en gris, aunque
 * estuvieran fijadas: ya no son algo por hacer.
 */
export function arrangeBoard(notes: NoteDTO[], now: Date = new Date()) {
  const past: NoteDTO[] = [];
  const pinned: NoteDTO[] = [];
  const dated: NoteDTO[] = [];
  const undated: NoteDTO[] = [];
  for (const note of notes) {
    if (isNotePast(note, now)) past.push(note);
    else if (note.pinned) pinned.push(note);
    else if (note.startAt) dated.push(note);
    else undated.push(note);
  }
  const recentFirst = (a: NoteDTO, b: NoteDTO) => b.updatedAt.localeCompare(a.updatedAt);
  pinned.sort(recentFirst);
  dated.sort((a, b) => a.startAt!.localeCompare(b.startAt!));
  undated.sort(recentFirst);
  past.sort((a, b) => (b.startAt ?? "").localeCompare(a.startAt ?? ""));
  return { pinned, others: [...dated, ...undated], past };
}
