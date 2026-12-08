"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import NoteCard from "@/components/notes/NoteCard";
import NoteEditor from "@/components/notes/NoteEditor";
import { listNotes, updateNote } from "@/components/notes/notesApi";
import { CalendarIcon, ChecklistIcon } from "@/components/notes/icons";
import { arrangeBoard, formatNoteDay, type NoteDTO, type NoteInput, type NoteScheduleInput } from "@/lib/notes";
import { chihuahuaDateKey } from "@/lib/timezone";

type Tab = "NOTES" | "AGENDA" | "ARCHIVE";

const TABS: { id: Tab; label: string }[] = [
  { id: "NOTES", label: "notas" },
  { id: "AGENDA", label: "con fecha" },
  { id: "ARCHIVE", label: "archivo" },
];

type EditorState =
  | { mode: "edit"; note: NoteDTO }
  | { mode: "new"; checklist?: boolean; schedule?: NoteScheduleInput }
  | null;

type Toast = { message: string; undo?: () => void } | null;

export default function NotesPage() {
  const [tab, setTab] = useState<Tab>("NOTES");
  const [notes, setNotes] = useState<NoteDTO[]>([]);
  const [term, setTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [editor, setEditor] = useState<EditorState>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [showPast, setShowPast] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const view = tab === "ARCHIVE" ? "archived" : "active";

  const showToast = useCallback((next: Toast) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(next);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }, []);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  // Búsqueda en el servidor (incluye el texto de los pendientes), con retardo
  // para no disparar una petición por tecla.
  useEffect(() => {
    let cancelled = false;
    const q = term.trim();
    const timeout = setTimeout(() => {
      setLoading(true);
      listNotes({ view, q: q || undefined })
        .then((data) => {
          if (cancelled) return;
          setNotes(data);
          setLoadError(false);
        })
        .catch(() => {
          if (!cancelled) setLoadError(true);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, q ? 250 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [view, term]);

  // ── Mutaciones
  const belongsToView = useCallback(
    (note: NoteDTO) => (view === "archived" ? note.archived : !note.archived),
    [view]
  );

  const upsert = useCallback(
    (note: NoteDTO) => {
      setNotes((prev) => {
        const rest = prev.filter((n) => n.id !== note.id);
        return belongsToView(note) ? [note, ...rest] : rest;
      });
    },
    [belongsToView]
  );

  /** Cambio optimista: se ve al instante y se revierte si el servidor falla. */
  const patchOptimistic = useCallback(
    async (note: NoteDTO, patch: NoteInput, preview: Partial<NoteDTO>) => {
      setNotes((prev) => prev.map((n) => (n.id === note.id ? { ...n, ...preview } : n)));
      try {
        upsert(await updateNote(note.id, patch));
      } catch {
        setNotes((prev) => prev.map((n) => (n.id === note.id ? note : n)));
        showToast({ message: "No se pudo guardar el cambio" });
      }
    },
    [upsert, showToast]
  );

  const togglePin = (note: NoteDTO) =>
    patchOptimistic(note, { pinned: !note.pinned }, { pinned: !note.pinned });

  const toggleItem = (note: NoteDTO, itemId: string) => {
    const items = note.items.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i));
    patchOptimistic(note, { items }, { items });
  };

  const handleSaved = (saved: NoteDTO) => {
    const previous = editor?.mode === "edit" ? editor.note : null;
    upsert(saved);

    if (previous && previous.archived !== saved.archived) {
      showToast({
        message: saved.archived ? "Nota archivada" : "Nota restaurada",
        undo: async () => {
          setToast(null);
          try {
            upsert(await updateNote(saved.id, { archived: previous.archived }));
          } catch {
            showToast({ message: "No se pudo deshacer" });
          }
        },
      });
    }
  };

  const handleDeleted = (id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    showToast({ message: "Nota borrada" });
  };

  // ── Vistas derivadas
  const board = useMemo(() => arrangeBoard(notes), [notes]);

  const agenda = useMemo(() => {
    const todayKey = chihuahuaDateKey(new Date());
    const dated = notes
      .filter((n) => n.startAt)
      .sort((a, b) => a.startAt!.localeCompare(b.startAt!));

    const group = (list: NoteDTO[]) => {
      const days = new Map<string, NoteDTO[]>();
      for (const n of list) {
        const key = chihuahuaDateKey(new Date(n.startAt!));
        days.set(key, [...(days.get(key) ?? []), n]);
      }
      return [...days.entries()];
    };

    const upcoming = dated.filter((n) => chihuahuaDateKey(new Date(n.startAt!)) >= todayKey);
    const past = dated.filter((n) => chihuahuaDateKey(new Date(n.startAt!)) < todayKey).reverse();
    return { upcoming: group(upcoming), past: group(past), pastCount: past.length };
  }, [notes]);

  const newDatedNote = () =>
    setEditor({
      mode: "new",
      schedule: { date: chihuahuaDateKey(new Date()), startTime: null, endTime: null, blocksSchedule: false },
    });

  const renderGrid = (list: NoteDTO[], past = false) => (
    <div className="columns-2 gap-3 [column-width:160px] md:columns-3 xl:columns-4">
      {list.map((note) => (
        <NoteCard
          key={note.id}
          note={note}
          past={past}
          onOpen={() => setEditor({ mode: "edit", note })}
          onTogglePin={() => togglePin(note)}
          onToggleItem={(itemId) => toggleItem(note, itemId)}
        />
      ))}
    </div>
  );

  const sectionLabel = (text: string) => <h2 className="ui-eyebrow mb-2 px-0.5">{text}</h2>;

  const pastHeading = (text: string) => (
    <p className="mb-3 mt-[22px] flex items-center gap-2.5 text-[.86rem] font-medium text-soft after:h-px after:flex-1 after:bg-ink/[.14]">
      {text}
    </p>
  );

  const emptyState = (title: string, hint: string) => (
    <div className="ui-empty">
      <p className="text-ink">{title}</p>
      <p className="mt-1 text-[.88rem]">{hint}</p>
    </div>
  );

  const searching = term.trim().length > 0;

  return (
    <main className="mx-auto max-w-[760px] px-4 pt-1.5 pb-10 lg:mx-0 lg:max-w-[1100px] lg:px-7">
      <h1 className="ui-ptitle mt-1.5">notas</h1>
      <p className="ui-eyebrow mb-3.5">pendientes, compras y recordatorios</p>

      {/* Captura rápida */}
      <div className="flex min-h-[52px] items-center gap-1 rounded-[14px] bg-paper pr-1.5 shadow-[inset_0_0_0_1.5px_rgb(42_36_33/.14)]">
        <button type="button" onClick={() => setEditor({ mode: "new" })} className="min-h-[48px] flex-1 px-3.5 text-left text-soft">
          Escribe una nota…
        </button>
        <button
          type="button"
          onClick={() => setEditor({ mode: "new", checklist: true })}
          aria-label="Nueva lista de pendientes"
          title="Nueva lista"
          className="ui-iconbtn text-soft"
        >
          <ChecklistIcon className="h-[22px] w-[22px]" />
        </button>
        <button type="button" onClick={newDatedNote} aria-label="Nueva nota con fecha" title="Nota con fecha" className="ui-iconbtn text-soft">
          <CalendarIcon className="h-[22px] w-[22px]" />
        </button>
      </div>

      {/* Pestañas + búsqueda */}
      <div className="mb-4 mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="ui-tabs" role="tablist" aria-label="Qué notas ver">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <label htmlFor="note-search" className="sr-only">Buscar en notas</label>
        <input
          id="note-search"
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="buscar…"
          className="ui-input min-h-[44px] flex-1 bg-paper sm:max-w-xs"
        />
      </div>

      <div key={loading ? "loading" : tab} className="ui-fade">
      {loading ? (
        <div className="columns-2 gap-3 md:columns-3 xl:columns-4">
          {[120, 80, 160, 96, 140, 72].map((h, i) => (
            <div key={i} className="ui-ticket mb-3 animate-pulse break-inside-avoid" style={{ height: h }} />
          ))}
        </div>
      ) : loadError ? (
        emptyState("No se pudieron cargar las notas", "Revisa tu conexión y vuelve a intentarlo.")
      ) : tab === "NOTES" ? (
        notes.length === 0 ? (
          searching
            ? emptyState("Sin resultados", "Prueba con otra palabra.")
            : emptyState("Aún no hay notas", "Anota el tianguis, la fisio o lo que necesites recordar.")
        ) : (
          <div>
            {board.pinned.length > 0 && (
              <section className="mb-4">
                {sectionLabel("fijadas")}
                {renderGrid(board.pinned)}
              </section>
            )}
            {board.others.length > 0 && (
              <section>
                {board.pinned.length > 0 && sectionLabel("las demás")}
                {renderGrid(board.others)}
              </section>
            )}
            {/* Las que ya pasaron se van al final, en gris, para no confundirlas con lo que viene. */}
            {board.past.length > 0 && (
              <section data-testid="notes-past">
                {pastHeading("ya pasaron")}
                {renderGrid(board.past, true)}
              </section>
            )}
          </div>
        )
      ) : tab === "AGENDA" ? (
        agenda.upcoming.length === 0 && agenda.pastCount === 0 ? (
          emptyState("Nada con fecha", "Agrega una fecha a una nota para verla aquí y en el calendario.")
        ) : (
          <div className="space-y-5">
            {agenda.upcoming.length === 0 && emptyState("Nada próximo", "Las notas que ya pasaron están abajo.")}
            {agenda.upcoming.map(([key, list]) => (
              <section key={key}>
                {sectionLabel(formatNoteDay(list[0].startAt!))}
                {renderGrid(list)}
              </section>
            ))}
            {agenda.pastCount > 0 && (
              <div>
                <button type="button" onClick={() => setShowPast((v) => !v)} className="ui-link">
                  {showPast ? "ocultar las que ya pasaron" : `ver las que ya pasaron (${agenda.pastCount})`}
                </button>
                {showPast && (
                  <div className="mt-3 space-y-5">
                    {agenda.past.map(([key, list]) => (
                      <section key={key}>
                        {sectionLabel(formatNoteDay(list[0].startAt!))}
                        {renderGrid(list, true)}
                      </section>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )
      ) : notes.length === 0 ? (
        emptyState(searching ? "Sin resultados" : "Archivo vacío", "Las notas que archives quedan guardadas aquí.")
      ) : (
        renderGrid(notes)
      )}
      </div>

      {editor && (
        <NoteEditor
          key={editor.mode === "edit" ? editor.note.id : "new"}
          note={editor.mode === "edit" ? editor.note : undefined}
          initialSchedule={editor.mode === "new" ? editor.schedule ?? null : null}
          startWithChecklist={editor.mode === "new" && editor.checklist}
          onClose={() => setEditor(null)}
          onSaved={handleSaved}
          onDeleted={handleDeleted}
        />
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-[calc(72px+22px+env(safe-area-inset-bottom))] left-1/2 z-50 flex max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-3 rounded-xl bg-ink py-2.5 pl-[18px] pr-2 text-[.9rem] text-paper lg:bottom-6"
        >
          <span>{toast.message}</span>
          {toast.undo && (
            <button type="button" onClick={toast.undo} className="min-h-[40px] rounded-lg px-3 text-petal underline underline-offset-4">
              deshacer
            </button>
          )}
        </div>
      )}
    </main>
  );
}
