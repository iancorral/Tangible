"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  NOTE_COLORS,
  NOTE_LIMITS,
  isNoteEmpty,
  toScheduleInput,
  type NoteColor,
  type NoteDTO,
  type NoteInput,
  type NoteItem,
  type NoteScheduleInput,
} from "@/lib/notes";
import { chihuahuaDateKey } from "@/lib/timezone";
import { createNote, deleteNote, newItemId, updateNote } from "./notesApi";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { ArchiveIcon, CalendarIcon, ChecklistIcon, LockIcon, PinIcon, TrashIcon, XIcon } from "./icons";

const DEFAULT_START = "10:00";
const DEFAULT_END = "11:00";

interface Props {
  /** Nota a editar; sin ella el editor crea una nueva. */
  note?: NoteDTO;
  /** Valores iniciales de una nota nueva (p. ej. la fecha del calendario). */
  initialSchedule?: NoteScheduleInput | null;
  startWithChecklist?: boolean;
  onClose: () => void;
  onSaved: (note: NoteDTO) => void;
  onDeleted?: (id: string) => void;
}

type Draft = {
  title: string;
  body: string;
  items: NoteItem[];
  color: NoteColor;
  pinned: boolean;
  schedule: NoteScheduleInput | null;
};

function toPayload(draft: Draft): NoteInput {
  return {
    title: draft.title.trim(),
    body: draft.body.replace(/\s+$/, ""),
    items: draft.items
      .map((i) => ({ ...i, text: i.text.trim() }))
      .filter((i) => i.text),
    color: draft.color,
    pinned: draft.pinned,
    schedule: draft.schedule,
  };
}

function scheduleError(schedule: NoteScheduleInput | null): string | null {
  if (!schedule) return null;
  if (!schedule.date) return "Elige un día para la nota";
  if (schedule.startTime && schedule.endTime && schedule.endTime <= schedule.startTime) {
    return "La hora de fin debe ser después del inicio";
  }
  return null;
}

export default function NoteEditor({
  note,
  initialSchedule = null,
  startWithChecklist = false,
  onClose,
  onSaved,
  onDeleted,
}: Props) {
  const initial = useMemo<Draft>(
    () => ({
      title: note?.title ?? "",
      body: note?.body ?? "",
      items:
        note?.items ??
        (startWithChecklist ? [{ id: newItemId(), text: "", done: false }] : []),
      color: note?.color ?? "CREAM",
      pinned: note?.pinned ?? false,
      schedule: note ? toScheduleInput(note) : initialSchedule,
    }),
    // El borrador inicial se fija al abrir; cambios externos no deben pisarlo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [draft, setDraft] = useState<Draft>(initial);
  const [showList, setShowList] = useState(initial.items.length > 0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const itemRefs = useRef(new Map<string, HTMLInputElement>());
  const [focusItemId, setFocusItemId] = useState<string | null>(
    startWithChecklist && !note ? initial.items[0]?.id ?? null : null
  );
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const isNew = !note;
  const initialPayload = useMemo(() => JSON.stringify(toPayload(initial)), [initial]);
  const payload = toPayload(draft);
  const dirty = JSON.stringify(payload) !== initialPayload;

  const update = (patch: Partial<Draft>) => {
    setError(null);
    setDraft((d) => ({ ...d, ...patch }));
  };

  // ── Cerrar = guardar (como Keep). Solo pregunta cuando hay algo que corregir.
  const save = useCallback(async () => {
    if (saving) return;
    if (!dirty) return onClose();

    const empty = isNoteEmpty({
      title: payload.title ?? "",
      body: payload.body ?? "",
      items: payload.items ?? [],
    });
    if (empty) {
      if (isNew) return onClose();
      setError("La nota quedó vacía. Si ya no la necesitas, bórrala.");
      return;
    }
    const schedErr = scheduleError(draft.schedule);
    if (schedErr) {
      setError(schedErr);
      return;
    }

    setSaving(true);
    try {
      const saved = note ? await updateNote(note.id, payload) : await createNote(payload);
      onSaved(saved);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar la nota");
      setSaving(false);
    }
  }, [saving, dirty, payload, isNew, note, draft.schedule, onClose, onSaved]);

  const toggleArchive = async () => {
    if (!note) return;
    setSaving(true);
    try {
      // Si hubo cambios, se guardan junto con el archivado para no perderlos.
      const patch: NoteInput = dirty ? { ...payload, archived: !note.archived } : { archived: !note.archived };
      const saved = await updateNote(note.id, patch);
      onSaved(saved);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo archivar la nota");
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!note) return;
    setSaving(true);
    try {
      await deleteNote(note.id);
      onDeleted?.(note.id);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo borrar la nota");
      setSaving(false);
    }
  };

  // Esc guarda y cierra; Ctrl/⌘+Enter también, para quien escribe rápido.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (confirmDelete) setConfirmDelete(false);
        else save();
      } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save, confirmDelete]);

  // Evita que el fondo se desplace detrás del editor (también en iOS).
  useBodyScrollLock();

  useEffect(() => {
    if (!focusItemId) return;
    itemRefs.current.get(focusItemId)?.focus();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mueve el foco una sola vez y se limpia
    setFocusItemId(null);
  }, [focusItemId, draft.items]);

  // El texto crece con su contenido en lugar de mostrar una barra interna.
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft.body]);

  // ── Pendientes
  const setItem = (id: string, patch: Partial<NoteItem>) =>
    update({ items: draft.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });

  const addItemAfter = (index: number) => {
    if (draft.items.length >= NOTE_LIMITS.items) return;
    const item = { id: newItemId(), text: "", done: false };
    const items = [...draft.items];
    items.splice(index + 1, 0, item);
    update({ items });
    setFocusItemId(item.id);
  };

  const removeItem = (index: number, focusPrevious: boolean) => {
    const items = draft.items.filter((_, i) => i !== index);
    update({ items });
    if (focusPrevious && index > 0) setFocusItemId(draft.items[index - 1].id);
  };

  const toggleList = () => {
    if (showList) {
      // Quitar la lista no borra lo escrito: los pendientes pasan al texto.
      const lines = draft.items.filter((i) => i.text.trim()).map((i) => `• ${i.text.trim()}`);
      update({
        items: [],
        body: lines.length ? [draft.body.trimEnd(), ...lines].filter(Boolean).join("\n") : draft.body,
      });
      setShowList(false);
    } else {
      setShowList(true);
      if (draft.items.length === 0) {
        const item = { id: newItemId(), text: "", done: false };
        update({ items: [item] });
        setFocusItemId(item.id);
      }
    }
  };

  // ── Fecha
  const setSchedule = (patch: Partial<NoteScheduleInput>) => {
    if (!draft.schedule) return;
    update({ schedule: { ...draft.schedule, ...patch } });
  };

  const addSchedule = () =>
    update({
      schedule: {
        date: chihuahuaDateKey(new Date()),
        startTime: null,
        endTime: null,
        blocksSchedule: false,
      },
    });

  const palette = NOTE_COLORS[draft.color];
  const pending = draft.items.filter((i) => !i.done);
  const done = draft.items.filter((i) => i.done);

  const renderItem = (item: NoteItem) => {
    const index = draft.items.findIndex((i) => i.id === item.id);
    return (
      <li key={item.id} className="flex items-center gap-2 group/item">
        <input
          type="checkbox"
          checked={item.done}
          onChange={(e) => setItem(item.id, { done: e.target.checked })}
          aria-label={item.done ? "Marcar como pendiente" : "Marcar como hecho"}
          className="h-5 w-5 shrink-0 cursor-pointer accent-[#8E4560]"
        />
        <input
          ref={(el) => {
            if (el) itemRefs.current.set(item.id, el);
            else itemRefs.current.delete(item.id);
          }}
          value={item.text}
          maxLength={NOTE_LIMITS.itemText}
          onChange={(e) => setItem(item.id, { text: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) {
              e.preventDefault();
              addItemAfter(index);
            } else if (e.key === "Backspace" && item.text === "") {
              e.preventDefault();
              removeItem(index, true);
            }
          }}
          placeholder="Pendiente"
          className={`min-w-0 flex-1 bg-transparent py-1.5 text-base placeholder:text-soft/60 focus:outline-none ${
            item.done ? "text-soft line-through" : "text-ink"
          }`}
        />
        <button
          type="button"
          onClick={() => removeItem(index, false)}
          aria-label="Quitar pendiente"
          className="grid h-9 w-9 place-items-center rounded-lg text-soft hover:text-rose md:opacity-0 md:group-hover/item:opacity-100 md:focus:opacity-100"
        >
          <XIcon className="w-3.5 h-3.5" />
        </button>
      </li>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div className="ui-backdrop" onClick={save} aria-hidden="true" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={isNew ? "Nueva nota" : "Editar nota"}
        className={`relative z-10 flex max-h-[92dvh] w-full flex-col rounded-t-[22px] text-ink sm:max-w-lg sm:rounded-[22px] ${palette.card}`}
      >
        {/* Contenido */}
        <div className="flex-1 overflow-y-auto px-5 pt-5 pb-3">
          <div className="flex items-start gap-2">
            <input
              value={draft.title}
              onChange={(e) => update({ title: e.target.value })}
              maxLength={NOTE_LIMITS.title}
              placeholder="Título"
              autoFocus={isNew && !startWithChecklist}
              className="min-w-0 flex-1 bg-transparent text-[1.4rem] font-semibold text-ink placeholder:text-soft/60 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => update({ pinned: !draft.pinned })}
              aria-pressed={draft.pinned}
              aria-label={draft.pinned ? "Desfijar nota" : "Fijar nota"}
              className={`-mr-2 -mt-1 grid h-11 w-11 place-items-center rounded-xl hover:bg-ink/5 ${
                draft.pinned ? "text-rose" : "text-soft"
              }`}
            >
              <PinIcon className="w-5 h-5" filled={draft.pinned} />
            </button>
          </div>

          <textarea
            ref={bodyRef}
            value={draft.body}
            onChange={(e) => update({ body: e.target.value })}
            maxLength={NOTE_LIMITS.body}
            placeholder={showList ? "Detalles (opcional)" : "Escribe una nota…"}
            rows={showList ? 1 : 3}
            className="mt-2 w-full resize-none bg-transparent text-base leading-relaxed text-ink placeholder:text-soft/60 focus:outline-none"
          />

          {showList && (
            <div className="mt-1">
              <ul className="space-y-0.5">{pending.map(renderItem)}</ul>
              {draft.items.length < NOTE_LIMITS.items && (
                <button
                  type="button"
                  onClick={() => addItemAfter(draft.items.length - 1)}
                  className="mt-1 flex min-h-[40px] items-center gap-2 text-soft hover:text-ink"
                >
                  <span className="w-5 text-center">+</span> agregar pendiente
                </button>
              )}
              {done.length > 0 && (
                <div className="mt-3 border-t border-dashed border-ink/[.14] pt-2">
                  <p className="mb-1 text-[.82rem] text-soft">
                    hechos ({done.length})
                  </p>
                  <ul className="space-y-0.5">{done.map(renderItem)}</ul>
                </div>
              )}
            </div>
          )}

          {/* Fecha */}
          {draft.schedule ? (
            <section className="mt-4 space-y-3 rounded-[14px] bg-paper/70 p-3 shadow-[inset_0_0_0_1px_rgb(42_36_33/.1)]">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-[.9rem] text-ink">
                  <CalendarIcon className="w-3.5 h-3.5" /> Fecha
                </p>
                <button
                  type="button"
                  onClick={() => update({ schedule: null })}
                  className="ui-link min-h-[36px] text-[.85rem]"
                >
                  Quitar fecha
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={draft.schedule.date}
                  onChange={(e) => setSchedule({ date: e.target.value })}
                  aria-label="Día"
                  className="ui-input min-h-[44px] w-auto bg-paper"
                />
                <label className="flex min-h-[44px] cursor-pointer select-none items-center gap-2 text-[.9rem]">
                  <input
                    type="checkbox"
                    checked={draft.schedule.startTime === null}
                    onChange={(e) =>
                      setSchedule(
                        e.target.checked
                          ? { startTime: null, endTime: null }
                          : { startTime: DEFAULT_START, endTime: DEFAULT_END }
                      )
                    }
                    className="h-5 w-5 accent-[#8E4560]"
                  />
                  Todo el día
                </label>
              </div>

              {draft.schedule.startTime !== null && (
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    step={900}
                    value={draft.schedule.startTime}
                    onChange={(e) => setSchedule({ startTime: e.target.value || DEFAULT_START })}
                    aria-label="Hora de inicio"
                    className="ui-input min-h-[44px] w-auto bg-paper tabular-nums"
                  />
                  <span className="text-soft">–</span>
                  <input
                    type="time"
                    step={900}
                    value={draft.schedule.endTime ?? ""}
                    onChange={(e) => setSchedule({ endTime: e.target.value || null })}
                    aria-label="Hora de fin"
                    className="ui-input min-h-[44px] w-auto bg-paper tabular-nums"
                  />
                </div>
              )}

              <label className="flex items-start gap-3 cursor-pointer select-none">
                <span className="relative mt-0.5 shrink-0">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={draft.schedule.blocksSchedule}
                    onChange={(e) => setSchedule({ blocksSchedule: e.target.checked })}
                    className="peer sr-only"
                  />
                  <span className="block h-[30px] w-[50px] rounded-[15px] bg-ink/20 transition-colors peer-checked:bg-rose peer-focus-visible:ring-2 peer-focus-visible:ring-rose/40" />
                  <span className="absolute left-[3px] top-[3px] h-6 w-6 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
                </span>
                <span>
                  <span className="flex items-center gap-1 text-[.9rem] text-ink">
                    <LockIcon className="w-3 h-3" /> Apartar este horario
                  </span>
                  <span className="block text-[.82rem] leading-snug text-soft">
                    {draft.schedule.startTime === null
                      ? "Las clientas no podrán reservar en la web ese día."
                      : "Las clientas no podrán reservar en la web a esa hora."}{" "}
                    Tú sí puedes agendar desde el panel.
                  </span>
                </span>
              </label>
            </section>
          ) : null}

          {error && (
            <p role="alert" className="mt-3 text-[13px] text-red-700 font-medium bg-red-50 border border-red-100 px-3 py-2 rounded-xl">
              {error}
            </p>
          )}
        </div>

        {/* Barra inferior */}
        <div className="border-t border-ink/[.1] px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <p className="flex-1 px-2 text-[.9rem]">
                ¿Borrar esta nota? No se puede deshacer.
              </p>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="ui-btn ui-btn-soft ui-btn-small"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={remove}
                disabled={saving}
                className="ui-btn ui-btn-rose ui-btn-small"
              >
                Borrar
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
              <div className="flex w-full sm:w-auto items-center justify-center sm:justify-start gap-2 sm:gap-1.5 px-1" role="radiogroup" aria-label="Color de la nota">
                {(Object.keys(NOTE_COLORS) as NoteColor[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={draft.color === key}
                    aria-label={NOTE_COLORS[key].label}
                    title={NOTE_COLORS[key].label}
                    onClick={() => update({ color: key })}
                    className={`h-8 w-8 rounded-full shadow-[inset_0_0_0_1.5px_rgb(42_36_33/.18)] ${NOTE_COLORS[key].swatch} ${
                      draft.color === key ? "ring-2 ring-ink ring-offset-2" : ""
                    }`}
                  />
                ))}
              </div>

              <div className="flex w-full sm:w-auto items-center justify-end sm:ml-auto">
                <ToolButton label={showList ? "Quitar lista" : "Lista de pendientes"} active={showList} onClick={toggleList}>
                  <ChecklistIcon className="w-[18px] h-[18px]" />
                </ToolButton>
                {!draft.schedule && (
                  <ToolButton label="Agregar fecha" onClick={addSchedule}>
                    <CalendarIcon className="w-[18px] h-[18px]" />
                  </ToolButton>
                )}
                {note && (
                  <>
                    <ToolButton label={note.archived ? "Sacar del archivo" : "Archivar"} onClick={toggleArchive} disabled={saving}>
                      <ArchiveIcon className="w-[18px] h-[18px]" />
                    </ToolButton>
                    <ToolButton label="Borrar" onClick={() => setConfirmDelete(true)} disabled={saving}>
                      <TrashIcon className="w-[18px] h-[18px]" />
                    </ToolButton>
                  </>
                )}
                <button
                  type="button"
                  onClick={save}
                  disabled={saving}
                  className="ui-btn ui-btn-small ml-1"
                >
                  {saving ? "guardando…" : "Listo"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ToolButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={`grid h-11 w-11 place-items-center rounded-xl disabled:opacity-40 ${
        active ? "bg-ink/10 text-ink" : "text-soft hover:bg-ink/5 hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}
