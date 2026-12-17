"use client";

import { Suspense, useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useHydrated } from "@/hooks/useHydrated";
import {
  format, startOfMonth, endOfMonth, eachDayOfInterval,
  isSameMonth, isSameDay, isToday, isBefore, startOfDay,
  addMonths, subMonths, getDay,
} from "date-fns";
import { es } from "date-fns/locale";
import CreateAppointmentModal from "@/components/admin/CreateAppointmentModal";
import EditAppointmentModal from "@/components/admin/EditAppointmentModal";
import PaymentModal from "@/components/admin/PaymentModal";
import DayAgenda, { AgendaAppointment } from "@/components/admin/DayAgenda";
import BookingRequests from "@/components/admin/BookingRequests";
import DayDots from "@/components/admin/DayDots";
import { useStudio } from "@/components/admin/StudioContext";
import { useBookingRequests } from "@/hooks/useBookingRequests";
import { isExpired } from "@/lib/booking-requests";
import NoteEditor from "@/components/notes/NoteEditor";
import { listNotesInRange } from "@/components/notes/notesApi";
import { LockIcon } from "@/components/notes/icons";
import { chihuahuaToUTC, chihuahuaDateKey } from "@/lib/timezone";
import { formatNoteTime, type NoteDTO } from "@/lib/notes";

type DaySchedule = {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isDayOff: boolean;
};

const DAY_HEADERS = ["do", "lu", "ma", "mi", "ju", "vi", "sá"];

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg className="h-[22px] w-[22px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={dir === "left" ? "M14.5 6 8.5 12l6 6" : "m9.5 6 6 6-6 6"} />
    </svg>
  );
}

function CalendarContent() {
  const searchParams = useSearchParams();

  const [currentMonth, setCurrentMonth]   = useState(new Date());
  const [selectedDate,  setSelectedDate]  = useState(new Date());
  const [appointments,  setAppointments]  = useState<AgendaAppointment[]>([]);
  const [weekSchedule,  setWeekSchedule]  = useState<DaySchedule[]>([]);
  const [loading,       setLoading]       = useState(true);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [quickTime,        setQuickTime]       = useState<string | undefined>(undefined);
  const [editModal,        setEditModal]        = useState<AgendaAppointment | null>(null);
  const [paymentModal,     setPaymentModal]     = useState<AgendaAppointment | null>(null);
  const [moveModeId,       setMoveModeId]       = useState<string | null>(null);

  // Notas con fecha del mes visible. `noteEditor` es la nota abierta, o "new"
  // para crear una en el día seleccionado.
  const [notes,       setNotes]       = useState<NoteDTO[]>([]);
  const [noteEditor,  setNoteEditor]  = useState<NoteDTO | "new" | null>(null);

  // Deep-link desde el panel: /admin/calendar?date=2026-06-15 y ?new=1
  // (botón "Nueva cita" del inicio).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- abre lo que pide la URL (enlace desde el inicio)
    if (searchParams.get("new") === "1") setShowCreateModal(true);
    const p = searchParams.get("date");
    if (p && /^\d{4}-\d{2}-\d{2}$/.test(p)) {
      const [y, m, d] = p.split("-").map(Number);
      const date = new Date(y, m - 1, d);
      setSelectedDate(date);
      setCurrentMonth(date);
    }
  }, [searchParams]);

  // Deep-link desde Ingresos: ?cobrar=<id> abre el registro de pago de esa cita
  // en cuanto cargan las citas, una sola vez.
  const cobrarId = searchParams.get("cobrar");
  const openedCobrar = useRef<string | null>(null);
  useEffect(() => {
    if (!cobrarId || openedCobrar.current === cobrarId) return;
    const target = appointments.find((a) => a.id === cobrarId);
    if (!target) return;
    openedCobrar.current = cobrarId;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- abre lo que pide la URL (enlace desde Ingresos)
    setPaymentModal(target);
  }, [cobrarId, appointments]);

  const fetchAppointments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/appointments");
      if (res.ok) setAppointments(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial; enciende el indicador de carga antes de pedir
    fetchAppointments();
    fetch("/api/admin/schedule").then((r) => r.json()).then(setWeekSchedule);
  }, [fetchAppointments]);

  const studio = useStudio();
  const { requests, answer, dismiss } = useBookingRequests(studio.features.publicBooking, fetchAppointments);
  const requestsOnDay = (day: Date) =>
    requests.filter((r) => chihuahuaDateKey(new Date(r.date)) === format(day, "yyyy-MM-dd"));
  const holdsOnDay = (day: Date) => requestsOnDay(day).filter((r) => !r.answer && !isExpired(r.expiresAt));

  const monthFrom = format(startOfMonth(currentMonth), "yyyy-MM-dd");
  const monthTo   = format(endOfMonth(currentMonth), "yyyy-MM-dd");

  const fetchNotes = useCallback(async () => {
    try {
      setNotes(await listNotesInRange(monthFrom, monthTo));
    } catch {
      // Las notas son complementarias: si fallan, el calendario sigue sirviendo.
      setNotes([]);
    }
  }, [monthFrom, monthTo]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- recarga las notas al cambiar de mes
    fetchNotes();
  }, [fetchNotes]);

  const notesByDay = useMemo(() => {
    const map: Record<string, NoteDTO[]> = {};
    notes.forEach((n) => {
      if (!n.startAt) return;
      const key = chihuahuaDateKey(new Date(n.startAt));
      (map[key] ??= []).push(n);
    });
    return map;
  }, [notes]);

  const selectedDayNotes = notesByDay[format(selectedDate, "yyyy-MM-dd")] ?? [];

  // ── Calendario mensual ──
  const monthStart   = startOfMonth(currentMonth);
  const monthEnd     = endOfMonth(currentMonth);
  const days         = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startPadding = getDay(monthStart);

  const appointmentsByDay = useMemo(() => {
    const map: Record<string, AgendaAppointment[]> = {};
    appointments.forEach((a) => {
      // Agrupar por día de calendario de Chihuahua (no por la zona del navegador).
      const key = chihuahuaDateKey(new Date(a.date));
      if (!map[key]) map[key] = [];
      map[key].push(a);
    });
    return map;
  }, [appointments]);

  const confirmedOnDay = (day: Date) =>
    (appointmentsByDay[format(day, "yyyy-MM-dd")] ?? []).filter(
      (a) => a.status !== "CANCELLED"
    );

  // ── Agenda del día seleccionado ──
  const selectedDayAppointments = useMemo(
    () =>
      appointments
        .filter(
          (a) =>
            chihuahuaDateKey(new Date(a.date)) ===
            format(selectedDate, "yyyy-MM-dd")
        )
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
    [appointments, selectedDate]
  );

  const selectedSchedule =
    weekSchedule.find((s) => s.dayOfWeek === getDay(selectedDate)) ?? null;

  const isSelectedPast  = isBefore(selectedDate, startOfDay(new Date()));
  const isSelectedToday = isToday(selectedDate);

  // ── Handlers ──
  const handleSlotClick = (time: string) => {
    setQuickTime(time);
    setShowCreateModal(true);
  };

  const goToToday = () => {
    const today = new Date();
    setCurrentMonth(today);
    setSelectedDate(today);
  };

  /** Mueve la cita al día seleccionado en el calendario + la hora del slot */
  const handleDropMove = async (id: string, time: string) => {
    const [h, m] = time.split(":").map(Number);
    const newDate = chihuahuaToUTC(
      selectedDate.getFullYear(),
      selectedDate.getMonth() + 1,
      selectedDate.getDate(),
      h,
      m
    );

    const res = await fetch(`/api/admin/appointments/${id}/reschedule`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: newDate.toISOString() }),
    });

    if (res.ok) {
      const updated = await res.json();
      setAppointments((prev) =>
        prev.map((a) =>
          a.id === id
            ? { ...a, date: updated.date, endDate: updated.endDate }
            : a
        )
      );
    } else {
      const err = await res.json().catch(() => ({}));
      alert((err as { error?: string }).error ?? "No se pudo mover la cita.");
    }

    setMoveModeId(null);
  };

  const handleAppointmentUpdated = (
    id: string,
    data: Partial<AgendaAppointment>
  ) => {
    setAppointments((prev) =>
      prev.map((a) => (a.id === id ? { ...a, ...data } : a))
    );
  };

  return (
    <main className="mx-auto max-w-[760px] px-4 pt-1.5 pb-10 lg:mx-0 lg:max-w-[1100px] lg:px-7">
      <h1 className="ui-ptitle mb-4 mt-1.5">agenda</h1>

      <div className="lg:grid lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start lg:gap-6">
        {/* CALENDARIO DEL MES */}
        <div className="ui-ticket mb-[18px] px-3 pb-3 pt-3.5 lg:sticky lg:top-[90px]">
          <header className="mb-2 flex items-center justify-between">
            <button onClick={() => setCurrentMonth(subMonths(currentMonth, 1))} className="ui-iconbtn" aria-label="Mes anterior">
              <Chevron dir="left" />
            </button>
            <div className="flex items-center gap-2">
              <b className="text-[1.4rem] font-semibold">{format(currentMonth, "MMMM", { locale: es })}</b>
              {!isToday(selectedDate) && (
                <button onClick={goToToday} className="ui-btn ui-btn-soft ui-btn-small min-h-[34px] px-2.5">
                  hoy
                </button>
              )}
            </div>
            <button onClick={() => setCurrentMonth(addMonths(currentMonth, 1))} className="ui-iconbtn" aria-label="Mes siguiente">
              <Chevron dir="right" />
            </button>
          </header>

          <div className="grid grid-cols-7 gap-1 text-center">
            {DAY_HEADERS.map((d) => (
              <div key={d} className="py-1 text-[.72rem] text-soft">{d}</div>
            ))}
            {Array.from({ length: startPadding }).map((_, i) => (
              <div key={`pad-${i}`} />
            ))}
            {days.map((day) => {
              const confirmed = confirmedOnDay(day);
              const holds = holdsOnDay(day);
              const selected = isSameDay(day, selectedDate);
              const current = isToday(day);
              const inMonth = isSameMonth(day, currentMonth);
              const hasNotes = (notesByDay[format(day, "yyyy-MM-dd")]?.length ?? 0) > 0;
              const past = isBefore(day, startOfDay(new Date()));
              const closed = weekSchedule.find((s) => s.dayOfWeek === getDay(day))?.isDayOff ?? false;

              return (
                <button
                  key={day.toString()}
                  onClick={() => setSelectedDate(day)}
                  aria-pressed={selected}
                  aria-label={`${format(day, "EEEE d 'de' MMMM", { locale: es })}${
                    confirmed.length > 0 ? `, ${confirmed.length} ${confirmed.length === 1 ? "cita" : "citas"}` : ""
                  }${holds.length > 0 ? `, ${holds.length} por confirmar` : ""}`}
                  className={`relative grid min-h-[48px] content-center justify-items-center gap-[3px] rounded-xl text-[.95rem] ${
                    selected
                      ? "bg-ink text-paper"
                      : `${current ? "shadow-[inset_0_0_0_1.5px_rgb(42_36_33)]" : ""} ${
                          !inMonth || past ? "text-ink/30" : closed ? "text-ink/35 line-through" : "text-ink"
                        } hover:bg-ink/[.04]`
                  }`}
                >
                  {format(day, "d")}
                  <DayDots appointments={confirmed} requests={holds} hasNotes={hasNotes} selected={selected} past={past} />
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <span className="ui-chip ui-st-pend">pendiente</span>
            <span className="ui-chip ui-st-dep">anticipo</span>
            <span className="ui-chip ui-st-paid">pagado</span>
            <span className="ui-chip ui-st-note">nota</span>
            {days.some((day) => holdsOnDay(day).length > 0) && <span className="ui-chip ui-st-req">por confirmar</span>}
          </div>
        </div>

        {/* LÍNEA DEL DÍA */}
        <div className="ui-ticket px-3.5 pb-3 pt-1.5">
          <header className="flex flex-wrap items-center justify-between gap-2 pb-2 pt-2.5">
            <div>
              <h2 className="ui-sec">{format(selectedDate, "EEEE d 'de' MMMM", { locale: es })}</h2>
              {isSelectedPast && <p className="ui-eyebrow">Fecha pasada: lo que registres queda en el historial.</p>}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setNoteEditor("new")} className="ui-btn ui-btn-soft ui-btn-small">
                + nota
              </button>
              <button type="button" onClick={() => { setQuickTime(undefined); setShowCreateModal(true); }} className="ui-btn ui-btn-small">
                + cita
              </button>
            </div>
          </header>

          {/* El día elegido entra con un fundido corto al cambiar de fecha. */}
          <div key={selectedDate.toDateString()} className="ui-fade">
          <BookingRequests requests={requestsOnDay(selectedDate)} onAnswer={answer} onDismiss={dismiss} className="mb-4" />

          {/* NOTAS DEL DÍA */}
          {selectedDayNotes.length > 0 && (
            <ul className="mb-2 space-y-1.5">
              {selectedDayNotes.map((note) => (
                <li key={note.id}>
                  <button type="button" onClick={() => setNoteEditor(note)} className="ui-block ui-st-note">
                    <span className="flex items-center gap-2">
                      <span className="ui-name min-w-0 flex-1 truncate text-inherit">
                        {note.title || note.body.split("\n")[0] || note.items[0]?.text || "Nota"}
                      </span>
                      {note.blocksSchedule && <LockIcon className="h-4 w-4 shrink-0" />}
                    </span>
                    <small className="block text-[.8rem] opacity-85">
                      {formatNoteTime(note)}
                      {note.blocksSchedule ? " · horario apartado" : ""}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <DayAgenda
            appointments={selectedDayAppointments}
            schedule={selectedSchedule}
            loading={loading}
            isPast={isSelectedPast}
            isCurrentDay={isSelectedToday}
            moveModeId={moveModeId}
            onSlotClick={handleSlotClick}
            onAppointmentClick={(app) => setEditModal(app)}
            onPaymentClick={(app) => setPaymentModal(app)}
            onStartMove={(app) => setMoveModeId(app.id)}
            onDropMove={(time) => {
              if (moveModeId) handleDropMove(moveModeId, time);
            }}
            onCancelMove={() => setMoveModeId(null)}
          />
          </div>
        </div>
      </div>

      {/* Modal: nueva cita */}
      {showCreateModal && (
        <CreateAppointmentModal
          onClose={() => {
            setShowCreateModal(false);
            setQuickTime(undefined);
            // Que recargar la página no vuelva a abrir el modal de ?new=1.
            if (searchParams.get("new")) {
              const url = new URL(window.location.href);
              url.searchParams.delete("new");
              window.history.replaceState(null, "", url);
            }
          }}
          onCreated={() => {
            // Solo refrescamos; el modal muestra el paso de confirmación y se
            // cierra con su propio botón (onClose).
            fetchAppointments();
          }}
          preselectedDate={selectedDate}
          preselectedTime={quickTime}
        />
      )}

      {/* Modal: editar cita (servicios + clienta, sin fecha) */}
      {editModal && (
        <EditAppointmentModal
          appointment={editModal}
          onClose={() => setEditModal(null)}
          onUpdated={(data) => {
            handleAppointmentUpdated(editModal.id, data);
            setEditModal(null);
          }}
          onStatusChange={(status) => {
            handleAppointmentUpdated(editModal.id, { status });
            setEditModal(null);
          }}
        />
      )}

      {/* Modal: nota */}
      {noteEditor && (
        <NoteEditor
          key={noteEditor === "new" ? "new" : noteEditor.id}
          note={noteEditor === "new" ? undefined : noteEditor}
          initialSchedule={{
            date: format(selectedDate, "yyyy-MM-dd"),
            startTime: null,
            endTime: null,
            blocksSchedule: false,
          }}
          onClose={() => setNoteEditor(null)}
          onSaved={() => fetchNotes()}
          onDeleted={(id) => setNotes((prev) => prev.filter((n) => n.id !== id))}
        />
      )}

      {/* Modal: pago */}
      {paymentModal && (
        <PaymentModal
          appointmentId={paymentModal.id}
          clientName={paymentModal.clientName}
          currentPaymentStatus={
            (paymentModal.paymentStatus as "PENDING" | "PARTIAL" | "PAID") ?? "PENDING"
          }
          currentPaymentMethod={paymentModal.paymentMethod}
          currentFinalPrice={paymentModal.finalPrice}
          currentDepositPaid={paymentModal.depositPaid}
          currentDepositAmount={paymentModal.depositAmount}
          services={paymentModal.services}
          onClose={() => setPaymentModal(null)}
          onUpdated={(data) => {
            handleAppointmentUpdated(paymentModal.id, data);
            setPaymentModal(null);
          }}
        />
      )}
    </main>
  );
}

export default function CalendarPage() {
  // Todo el calendario parte de "hoy" en el reloj del celular; se arma solo en
  // el navegador para no chocar con el día del servidor (UTC).
  const hydrated = useHydrated();
  const fallback = <div className="min-h-[60dvh]" />;
  if (!hydrated) return fallback;
  return (
    <Suspense fallback={fallback}>
      <CalendarContent />
    </Suspense>
  );
}