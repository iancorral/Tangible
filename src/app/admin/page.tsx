"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import MetricsDashboard from '@/components/admin/MetricsDashboard';
import BookingRequests from '@/components/admin/BookingRequests';
import PaymentBadge from '@/components/admin/PaymentBadge';
import FreeTag from '@/components/admin/FreeTag';
import WhatsAppIcon from '@/components/icons/WhatsAppIcon';
import { SensitiveAmount } from '@/components/privacy';
import { getAppointmentAmount, isFreeAmount } from '@/lib/pricing';
import { buildReminderUrl } from '@/lib/whatsapp';
import { useAdminHref, useStudio } from '@/components/admin/StudioContext';
import { useBookingRequests } from '@/hooks/useBookingRequests';
import {
  formatChihuahuaTime,
  formatChihuahuaDate,
  getChihuahuaParts,
  chihuahuaDateKey,
} from '@/lib/timezone';

type Service = { id: string; name: string; price: number; duration: number };
type Appointment = {
  id: string;
  date: string | Date;
  endDate: string | Date;
  clientName: string;
  clientPhone: string | null;
  status: string;
  services: Service[];
  paymentStatus: string;
  paymentMethod?: string | null;
  finalPrice?: number | null;
  createdByAdmin?: boolean;
};

type Reminder = {
  id: string; // appointmentId
  clientName: string;
  clientPhone: string;
  date: string; // instante UTC de la cita
  services: { name: string }[];
  reminderSent: boolean;
};

type AppointmentTab = 'UPCOMING' | 'HISTORY' | 'CANCELLED';

const TABS: { id: AppointmentTab; label: string; empty: string }[] = [
  { id: 'UPCOMING', label: 'próximas', empty: 'No hay citas próximas.' },
  { id: 'HISTORY', label: 'historial', empty: 'Aún no hay citas en el historial.' },
  { id: 'CANCELLED', label: 'canceladas', empty: 'No hay citas canceladas.' },
];

export default function AdminDashboard() {
  const adminPath = useAdminHref();
  const studio = useStudio();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [filter, setFilter] = useState<AppointmentTab>('UPCOMING');
  const [loading, setLoading] = useState(true);
  const [reminders, setReminders] = useState<Reminder[]>([]);

  const loadAppointments = useCallback(
    () =>
      fetch('/api/appointments')
        .then((res) => res.json())
        .then(setAppointments)
        .catch((error) => console.error(error))
        .finally(() => setLoading(false)),
    []
  );
  const { requests, answer, dismiss } = useBookingRequests(studio.features.publicBooking, loadAppointments);

  useEffect(() => {
    let cancelled = false;

    loadAppointments();

    fetch('/api/admin/reminders')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data)) setReminders(data);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [loadAppointments]);

  const [openedIds, setOpenedIds] = useState<Set<string>>(new Set());

  const setReminderSent = useCallback(async (appointmentId: string, sent: boolean) => {
    setReminders(prev =>
      prev.map(r => (r.id === appointmentId ? { ...r, reminderSent: sent } : r))
    );
    await fetch('/api/admin/reminders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appointmentId, sent }),
    }).catch(() => {});
  }, []);
  const openReminder = useCallback((r: Reminder) => {
    const url = buildReminderUrl(r.clientPhone, {
      clientName: r.clientName,
      date: r.date,
      serviceNames: r.services.map(s => s.name),
    });
    window.open(url, '_blank', 'noopener,noreferrer');
    setOpenedIds(prev => new Set(prev).add(r.id));
  }, []);

  const undoSent = useCallback((appointmentId: string) => {
    setOpenedIds(prev => {
      const next = new Set(prev);
      next.delete(appointmentId);
      return next;
    });
    setReminderSent(appointmentId, false);
  }, [setReminderSent]);

  const openNextReminder = useCallback(() => {
    const next = reminders.find(r => !r.reminderSent && !openedIds.has(r.id));
    if (next) openReminder(next);
  }, [reminders, openedIds, openReminder]);

  const unopenedCount = reminders.filter(r => !r.reminderSent && !openedIds.has(r.id)).length;

  // A cancelled appointment always belongs to its own tab, whether it already
  // happened or not; the rest split on whether they have finished.
  const appointmentsByTab = useMemo(() => {
    const now = new Date().getTime();
    const groups: Record<AppointmentTab, Appointment[]> = {
      UPCOMING: [],
      HISTORY: [],
      CANCELLED: [],
    };

    appointments.forEach(app => {
      if (app.status === 'CANCELLED') groups.CANCELLED.push(app);
      else if (new Date(app.endDate).getTime() < now) groups.HISTORY.push(app);
      else groups.UPCOMING.push(app);
    });

    const soonestFirst = (a: Appointment, b: Appointment) =>
      new Date(a.date).getTime() - new Date(b.date).getTime();
    const mostRecentFirst = (a: Appointment, b: Appointment) =>
      new Date(b.date).getTime() - new Date(a.date).getTime();

    groups.UPCOMING.sort(soonestFirst);
    groups.HISTORY.sort(mostRecentFirst);
    groups.CANCELLED.sort(mostRecentFirst);

    return groups;
  }, [appointments]);

  const activeTab = TABS.find(tab => tab.id === filter) ?? TABS[0];
  const visibleAppointments = appointmentsByTab[filter];

  const now = new Date();
  const todayKey = chihuahuaDateKey(now);
  const tomorrowKey = chihuahuaDateKey(new Date(now.getTime() + 86_400_000));
  const hour = getChihuahuaParts(now).hour;
  const greeting = hour < 12 ? 'buenos días' : hour < 19 ? 'buenas tardes' : 'buenas noches';

  const todayAppointments = appointmentsByTab.UPCOMING.filter(
    (a) => chihuahuaDateKey(new Date(a.date)) === todayKey
  );
  const nextToday = todayAppointments[0];

  // Agrupa la lista por día de Chihuahua conservando el orden de la pestaña.
  const groupedAppointments: { key: string; items: Appointment[] }[] = [];
  for (const app of visibleAppointments) {
    const key = chihuahuaDateKey(new Date(app.date));
    const last = groupedAppointments[groupedAppointments.length - 1];
    if (last?.key === key) last.items.push(app);
    else groupedAppointments.push({ key, items: [app] });
  }

  const dayLabel = (key: string, sample: Date) =>
    key === todayKey ? 'hoy' : key === tomorrowKey ? 'mañana' : formatChihuahuaDate(sample);

  return (
    <main className="mx-auto max-w-[760px] px-4 pt-1.5 pb-10 lg:mx-0 lg:max-w-[1100px] lg:px-7">
      <div className="pb-[18px] pt-2">
        <p suppressHydrationWarning className="ui-eyebrow">{formatChihuahuaDate(now)}</p>
        <h1 suppressHydrationWarning className="text-[clamp(2rem,8vw,2.6rem)] font-semibold leading-tight text-ink">
          {greeting}, {studio.firstName.toLowerCase()}
        </h1>
      </div>

      {/* Sin botón de cerrar a propósito: un aviso que se puede descartar nadie
          lo atiende. Desaparece solo cuando se cambia la contraseña. */}
      {studio.temporaryPassword && (
        <div role="status" className="ui-st-pend mb-5 rounded-2xl px-4 py-3">
          <p className="text-[.95rem] leading-snug">
            Entraste con una contraseña temporal. Cámbiala para que tu panel sea privado.
          </p>
          <Link href="/cambiar-contrasena" className="mt-1 inline-flex min-h-[40px] items-center underline underline-offset-4">
            cambiar contraseña
          </Link>
        </div>
      )}

      <div className="lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="min-w-0">
          {/* SIGUIENTE CITA DE HOY */}
          {!loading && (
            <Link
              href={adminPath(`/calendar?date=${todayKey}`)}
              className="ui-ticket mb-[26px] grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 px-4 pb-3.5 pt-4"
            >
              {nextToday ? (
                <>
                  <p className="row-span-3 self-center text-[2.2rem] leading-none tabular-nums" style={{ letterSpacing: '-.02em' }}>
                    {formatChihuahuaTime(new Date(nextToday.date))}
                    <small className="mt-1.5 block text-[.8rem] text-soft" style={{ letterSpacing: 0 }}>
                      {todayAppointments.length} {todayAppointments.length === 1 ? 'cita hoy' : 'citas hoy'}
                    </small>
                  </p>
                  <p className="text-[.82rem] text-rose">siguiente · hoy</p>
                  <p className="ui-name truncate">{nextToday.clientName}</p>
                  <p className="truncate text-[.88rem] text-soft">{nextToday.services.map((s) => s.name).join(', ')}</p>
                </>
              ) : (
                <>
                  <p className="row-span-2 self-center text-[2.2rem] leading-none tabular-nums">{todayAppointments.length}</p>
                  <p className="ui-name">No te quedan citas hoy</p>
                  <p className="text-[.88rem] text-soft">Toca para ver la agenda del día.</p>
                </>
              )}
            </Link>
          )}

          {/* SOLICITUDES DEL SITIO */}
          <BookingRequests requests={requests} onAnswer={answer} onDismiss={dismiss} className="mb-[30px]" />

          {/* RECORDATORIOS — citas de mañana */}
          {reminders.length > 0 && (
            <section className="mb-[30px]">
              <header className="mb-3 flex items-center justify-between gap-2.5">
                <h2 className="ui-sec">recordatorios para mañana</h2>
                {unopenedCount > 0 && (
                  <button onClick={openNextReminder} className="ui-btn ui-btn-wa ui-btn-small shrink-0">
                    <WhatsAppIcon className="h-[18px] w-[18px]" />
                    abrir siguiente
                  </button>
                )}
              </header>
              <ul className="ui-ticket px-3.5 py-1.5">
                {reminders.map((r) => {
                  const opened = openedIds.has(r.id);
                  return (
                    <li key={r.id} className="flex items-center gap-3 border-t border-dashed border-ink/[.14] py-2.5 first:border-t-0">
                      <div className="min-w-0 flex-1">
                        <p className={`truncate text-[1.2rem] font-semibold ${r.reminderSent ? 'text-soft' : 'text-ink'}`}>{r.clientName}</p>
                        <small className="block truncate text-[.82rem] text-soft">
                          {formatChihuahuaTime(new Date(r.date))} · {r.services.map((s) => s.name).join(', ')}
                        </small>
                      </div>
                      {r.reminderSent ? (
                        // Estado final: enviado. Permite deshacer si se marcó por error.
                        <div className="flex shrink-0 items-center gap-1">
                          <span className="text-[.85rem] text-[#1D5631]">enviado</span>
                          <button onClick={() => undoSent(r.id)} className="ui-link text-[.85rem]">deshacer</button>
                        </div>
                      ) : opened ? (
                        // Se abrió WhatsApp: la dueña confirma a mano que sí lo mandó.
                        <div className="flex shrink-0 items-center gap-1">
                          <button onClick={() => openReminder(r)} className="ui-link text-[.85rem]">reabrir</button>
                          <button onClick={() => setReminderSent(r.id, true)} className="ui-btn ui-btn-small">ya lo envié</button>
                        </div>
                      ) : (
                        <button onClick={() => openReminder(r)} className="ui-btn ui-btn-wa ui-btn-small shrink-0">
                          <WhatsAppIcon className="h-[18px] w-[18px]" />
                          enviar
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className="ui-eyebrow mt-2 text-[.8rem]">
                Se abre WhatsApp con el mensaje listo. Al volver, marca que sí lo mandaste.
              </p>
            </section>
          )}

          {/* CITAS */}
          <section className="mb-[30px]">
            <div className="ui-tabs mb-1" role="tablist" aria-label="Qué citas ver">
              {TABS.map((tab) => (
                <button key={tab.id} role="tab" onClick={() => setFilter(tab.id)} aria-selected={filter === tab.id}>
                  {tab.label}
                  <span className="ml-1.5 tabular-nums text-soft">{appointmentsByTab[tab.id].length}</span>
                </button>
              ))}
            </div>

            <div key={loading ? "loading" : filter} className="ui-fade">
            {loading ? (
              <div className="mt-4 space-y-2.5">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="ui-ticket h-[92px] animate-pulse" />
                ))}
              </div>
            ) : visibleAppointments.length === 0 ? (
              <p className="ui-empty">{activeTab.empty}</p>
            ) : (
              groupedAppointments.map((group) => (
                <section key={group.key}>
                  <div className="mx-0.5 mb-2 mt-[22px] flex items-baseline justify-between">
                    <h2>{dayLabel(group.key, new Date(group.items[0].date))}</h2>
                    <span className="text-[.82rem] text-soft">
                      {group.items.length} {group.items.length === 1 ? 'cita' : 'citas'}
                    </span>
                  </div>
                  {group.items.map((app) => {
                    const price = getAppointmentAmount(app);
                    const isFree = isFreeAmount(price);
                    const start = new Date(app.date);
                    const minutes = Math.round((new Date(app.endDate).getTime() - start.getTime()) / 60000);
                    const cancelled = app.status === 'CANCELLED';
                    return (
                      <Link
                        key={app.id}
                        href={adminPath(`/calendar?date=${group.key}`)}
                        className={`ui-ticket mb-2.5 grid grid-cols-[64px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-0.5 p-3.5 ${cancelled ? 'opacity-60' : ''}`}
                      >
                        <p className="text-[1.12rem] leading-tight tabular-nums">
                          {formatChihuahuaTime(start)}
                          <small className="block text-[.76rem] text-soft">{minutes} min</small>
                        </p>
                        <div className="min-w-0">
                          <h3 className={`ui-name truncate ${cancelled ? 'line-through' : ''}`}>{app.clientName}</h3>
                          <p className="mb-2 mt-0.5 truncate text-[.86rem] text-soft">
                            {app.services.map((s) => s.name).join(', ')}
                          </p>
                          <PaymentBadge
                            paymentStatus={(app.paymentStatus as 'PENDING' | 'PARTIAL' | 'PAID') ?? 'PENDING'}
                            appStatus={app.status as 'CONFIRMED' | 'CANCELLED'}
                            createdByAdmin={app.createdByAdmin}
                            paymentMethod={app.paymentMethod}
                            isFree={isFree}
                          />
                        </div>
                        <div className="text-right">
                          {isFree ? <FreeTag /> : <SensitiveAmount value={price} className="ui-money" />}
                        </div>
                      </Link>
                    );
                  })}
                </section>
              ))
            )}
            </div>
          </section>
        </div>

        <div className="lg:sticky lg:top-[90px]">
          <MetricsDashboard layout="rail" />
        </div>
      </div>
    </main>
  );
}
