"use client";

import { useMemo, useState } from "react";
import {
  utcDateToChihuahuaMinutes,
  minutesToTimeLabel,
  CHIHUAHUA_UTC_OFFSET,
} from "@/lib/timezone";
import WhatsAppIcon from "@/components/icons/WhatsAppIcon";
import { METHOD_LABELS } from "@/components/admin/PaymentBadge";
import FreeTag from "@/components/admin/FreeTag";
import { SensitiveAmount } from "@/components/privacy";
import { getAppointmentAmount, isFreeAmount } from "@/lib/pricing";
import { normalizeWhatsappPhone } from "@/lib/whatsapp";

type Service = { id: string; name: string; price: number; duration: number; category: string };

export type AgendaAppointment = {
  id: string;
  date: string | Date;
  endDate: string | Date;
  clientName: string;
  clientPhone: string | null;
  status: string;
  paymentStatus: string;
  paymentMethod?: string | null;
  finalPrice?: number | null;
  depositPaid?: boolean;
  depositAmount?: number | null;
  adminNotes?: string | null;
  services: Service[];
};

interface Props {
  appointments: AgendaAppointment[];
  schedule: { startTime: string; endTime: string; isDayOff: boolean } | null;
  loading: boolean;
  isPast: boolean;
  isCurrentDay: boolean;
  moveModeId: string | null;
  onSlotClick: (time: string) => void;
  onAppointmentClick: (app: AgendaAppointment) => void;
  onPaymentClick: (app: AgendaAppointment) => void;
  onStartMove: (app: AgendaAppointment) => void;
  onDropMove: (time: string) => void;
  onCancelMove: () => void;
}

const SLOT_MINUTES = 30;
const ADMIN_START = 6 * 60;   // 06:00
const ADMIN_END = 22 * 60;    // 22:00

const PAYMENT_META: Record<string, { label: string; tone: string }> = {
  PENDING: { label: "pendiente", tone: "ui-st-pend" },
  PARTIAL: { label: "anticipo", tone: "ui-st-dep" },
  PAID: { label: "pagado", tone: "ui-st-paid" },
};

// Courtesy appointments have no payment state to report, so they get their own
// look instead of borrowing one of the payment colours.
const FREE_META = { label: "sin cobro", tone: "ui-st-free" };

function timeToMinutes(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export default function DayAgenda({
  appointments, schedule, loading, isPast, isCurrentDay, moveModeId,
  onSlotClick, onAppointmentClick, onPaymentClick, onStartMove, onDropMove, onCancelMove,
}: Props) {

  // Minuto actual (hora de Chihuahua): distingue los slots de hoy que ya pasaron.
  const nowMinutes = useMemo(() => {
    const now = new Date();
    const chihuahuaHour = (now.getUTCHours() - CHIHUAHUA_UTC_OFFSET + 24) % 24;
    return chihuahuaHour * 60 + now.getUTCMinutes();
  }, []);

  // Por defecto, hoy la agenda arranca en el próximo slot (omite horas ya
  // pasadas para reducir ruido). El botón "horas anteriores" las revela para
  // registrar una cita que se olvidó agendar más temprano el mismo día.
  const [showEarlierToday, setShowEarlierToday] = useState(false);

  const nextSlotToday = useMemo(
    () => Math.max(ADMIN_START, Math.ceil(nowMinutes / SLOT_MINUTES) * SLOT_MINUTES),
    [nowMinutes]
  );

  const gridStart = isCurrentDay && !showEarlierToday ? nextSlotToday : ADMIN_START;
  const hasEarlierToday = isCurrentDay && nextSlotToday > ADMIN_START;

  if (loading) {
    return (
      <div className="p-8 text-center text-[13px] text-salon-gray animate-pulse lowercase">
        Cargando agenda...
      </div>
    );
  }

  const confirmedApps = appointments.filter((a) => a.status !== "CANCELLED");
  const cancelledApps = appointments.filter((a) => a.status === "CANCELLED");
  const publicStart = schedule ? timeToMinutes(schedule.startTime) : null;
  const publicEnd   = schedule ? timeToMinutes(schedule.endTime)   : null;
  const isDayOff    = schedule?.isDayOff ?? false;

  const appsByStart = new Map<number, AgendaAppointment>();
  confirmedApps.forEach((app) => {
    appsByStart.set(utcDateToChihuahuaMinutes(new Date(app.date)), app);
  });

  const rendered = new Set<string>();
  const rows: React.ReactNode[] = [];
  let t = gridStart;

  while (t < ADMIN_END) {
    const app = appsByStart.get(t);
    const inPublicHours =
      publicStart !== null && publicEnd !== null && t >= publicStart && t < publicEnd;

    if (app) {
      const appStart = utcDateToChihuahuaMinutes(new Date(app.date));
      const appEnd   = utcDateToChihuahuaMinutes(new Date(app.endDate));
      const durationMin = appEnd > appStart ? appEnd - appStart : appEnd + 1440 - appStart;
      const slotsSpan = Math.max(1, Math.ceil(durationMin / SLOT_MINUTES));

      rendered.add(app.id);
      rows.push(
        <div key={`row-${app.id}`} className="grid grid-cols-[54px_minmax(0,1fr)] gap-2.5 border-t border-dashed border-ink/[.14] py-1.5">
          <span className="pt-1 text-[.82rem] tabular-nums text-soft">{minutesToTimeLabel(appStart)}</span>
        <AppointmentCard
          key={`app-${app.id}`}
          app={app}
          past={isPast}
          isMoving={moveModeId === app.id}
          dimmed={moveModeId !== null && moveModeId !== app.id}
          onClick={() => onAppointmentClick(app)}
          onPaymentClick={() => onPaymentClick(app)}
          onMoveClick={() => onStartMove(app)}
          onCancelMove={onCancelMove}
        />
        </div>
      );

      t += slotsSpan * SLOT_MINUTES;
      continue;
    }

    const label = minutesToTimeLabel(t);
    const isDropTarget = moveModeId !== null;
    // Un slot es "pasado" si el día completo ya pasó, o si es una hora de hoy
    // anterior al momento actual (cita olvidada que se registra a posteriori).
    const slotPast = isPast || (isCurrentDay && t < nowMinutes);

    rows.push(
      <div key={`slot-${t}`} className="grid min-h-[44px] grid-cols-[54px_minmax(0,1fr)] gap-2.5 border-t border-dashed border-ink/[.14] py-1.5">
        <span className={`pt-1 text-[.82rem] tabular-nums ${slotPast || !inPublicHours ? "text-soft/60" : "text-soft"}`}>{label}</span>
        <button
          onClick={() => {
            if (isDropTarget) onDropMove(label);
            else onSlotClick(label);
          }}
          className={`rounded-[10px] px-2 text-left text-[.82rem] ${
            isDropTarget
              ? "bg-[#E1ECFC] text-[#1F4580] shadow-[inset_0_0_0_1.5px_#3D7FE0]"
              : "text-ink/35 hover:bg-ink/[.04] hover:text-soft"
          }`}
        >
          {isDropTarget
            ? "soltar aquí"
            : slotPast
            ? "+ registrar cita pasada"
            : !inPublicHours
            ? "+ fuera de horario"
            : "+ agregar"}
        </button>
      </div>
    );

    t += SLOT_MINUTES;
  }

  // Citas fuera de la cuadrícula (horario anterior al efectivo u otras)
  const extras = confirmedApps.filter((a) => !rendered.has(a.id));

  return (
    <div>
      {isDayOff && (
        <p className="ui-chip ui-chip-plain ui-st-off mb-2 w-full justify-center py-1.5">
          Día cerrado al público: puedes agendar desde aquí.
        </p>
      )}

      {moveModeId && (
        <div className="ui-st-dep mb-2 rounded-xl px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[.88rem]">Toca una hora libre para mover la cita.</span>
            <button onClick={onCancelMove} className="ui-link min-h-[36px] text-inherit">cancelar</button>
          </div>
          <p className="text-[.8rem] opacity-85">Para moverla a otro día, cambia el día en el calendario.</p>
        </div>
      )}

      {/* Hoy: revela las horas ya pasadas para registrar una cita olvidada. */}
      {hasEarlierToday && !moveModeId && (
        <button onClick={() => setShowEarlierToday((v) => !v)} className="ui-link mb-1 text-[.88rem]">
          {showEarlierToday ? "ocultar horas anteriores" : "registrar una cita de más temprano"}
        </button>
      )}

      {rows}

      {extras.length > 0 && (
        <>
          <p className="ui-eyebrow mb-1 mt-3">{isCurrentDay && !showEarlierToday ? "más temprano hoy" : "otras citas del día"}</p>
          <div className="space-y-2">
            {extras.map((app) => (
              <AppointmentCard
                key={`extra-${app.id}`}
                app={app}
                past={isPast}
                isMoving={moveModeId === app.id}
                dimmed={moveModeId !== null && moveModeId !== app.id}
                onClick={() => onAppointmentClick(app)}
                onPaymentClick={() => onPaymentClick(app)}
                onMoveClick={() => onStartMove(app)}
                onCancelMove={onCancelMove}
              />
            ))}
          </div>
        </>
      )}

      {cancelledApps.length > 0 && (
        <>
          <p className="ui-eyebrow mb-1 mt-4">canceladas ({cancelledApps.length})</p>
          <div className="space-y-2">
            {cancelledApps.map((app) => (
              <CancelledCard key={`cancel-${app.id}`} app={app} onClick={() => onAppointmentClick(app)} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// Cita cancelada: registro atenuado con indicador claro. Al tocarla se abre el
// modal de gestión, donde se puede restaurar o eliminar permanentemente.
function CancelledCard({
  app,
  onClick,
}: {
  app: AgendaAppointment;
  onClick: () => void;
}) {
  const startLabel = minutesToTimeLabel(utcDateToChihuahuaMinutes(new Date(app.date)));

  return (
    <button
      onClick={onClick}
      data-testid="agenda-cancelled"
      className="flex w-full items-center gap-3 rounded-xl bg-ink/[.04] px-3 py-2.5 text-left text-soft hover:bg-ink/[.07]"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium line-through">{app.clientName}</p>
        <p className="truncate text-[.8rem]">
          {startLabel} · {app.services.map((s) => s.name).join(", ")}
        </p>
      </div>
      <span className="ui-link min-h-0 shrink-0 text-[.85rem]">restaurar</span>
    </button>
  );
}

function AppointmentCard({
  app, past, isMoving, dimmed, onClick, onPaymentClick, onMoveClick, onCancelMove,
}: {
  app: AgendaAppointment;
  past: boolean;
  isMoving: boolean;
  dimmed: boolean;
  onClick: () => void;
  onPaymentClick: () => void;
  onMoveClick: () => void;
  onCancelMove: () => void;
}) {
  const startMin   = utcDateToChihuahuaMinutes(new Date(app.date));
  const endMin     = utcDateToChihuahuaMinutes(new Date(app.endDate));
  const startLabel = minutesToTimeLabel(startMin);
  const endLabel   = minutesToTimeLabel(endMin);
  const durationMin = endMin > startMin ? endMin - startMin : endMin + 1440 - startMin;
  const price      = getAppointmentAmount(app);
  const free       = isFreeAmount(price);
  const payment    = free
    ? FREE_META
    : PAYMENT_META[app.paymentStatus] ?? PAYMENT_META.PENDING;

  // Las citas pasadas se ven atenuadas (registro histórico), pero conservan
  // los botones para ajustar el pago o las notas después.
  return (
    <div
      data-testid="agenda-appt"
      className={`ui-block ${payment.tone} transition-opacity ${past ? "opacity-70" : ""} ${
        isMoving ? "ring-2 ring-[#3D7FE0] ring-offset-2 ring-offset-paper" : ""
      } ${dimmed ? "pointer-events-none opacity-40" : ""}`}
    >
      <button onClick={onClick} className="w-full text-left">
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0">
            <span className="block truncate text-[1.15rem] font-semibold leading-snug">{app.clientName}</span>
            <small className="block text-[.8rem] opacity-85">
              {startLabel} – {endLabel} · {durationMin} min
            </small>
            <small className="block text-[.8rem] opacity-85">{app.services.map((s) => s.name).join(", ")}</small>
          </span>
          {free ? <FreeTag className="shrink-0" /> : <SensitiveAmount value={price} className="ui-money shrink-0" />}
        </span>
      </button>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <button
          onClick={(e) => { e.stopPropagation(); onPaymentClick(); }}
          data-testid="payment-pill"
          className="inline-flex min-h-[36px] items-center rounded-[10px] bg-paper/80 px-3 text-[.85rem] hover:bg-paper"
        >
          {payment.label}
          {free
            ? ""
            : app.paymentStatus !== "PAID"
            ? " · cobrar"
            : app.paymentMethod && METHOD_LABELS[app.paymentMethod]
            ? ` · ${METHOD_LABELS[app.paymentMethod]}`
            : ""}
        </button>

        {/* Mover: al estar moviendo, el mismo botón cancela */}
        <button
          onClick={(e) => { e.stopPropagation(); if (isMoving) onCancelMove(); else onMoveClick(); }}
          className="inline-flex min-h-[36px] items-center rounded-[10px] bg-paper/80 px-3 text-[.85rem] hover:bg-paper"
        >
          {isMoving ? "cancelar" : "mover"}
        </button>

        {/* WhatsApp: solo si la cita tiene teléfono */}
        {app.clientPhone && (
          <a
            href={`https://wa.me/${normalizeWhatsappPhone(app.clientPhone)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            aria-label={`WhatsApp de ${app.clientName}`}
            className="ui-btn-wa ml-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]"
          >
            <WhatsAppIcon className="h-[18px] w-[18px]" />
          </a>
        )}
      </div>
    </div>
  );
}
