"use client";

import Switch from "@/components/admin/ui/Switch";
import { useState, useEffect } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";

const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

type DaySchedule = {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isDayOff: boolean;
};

type BlockedDate = {
  id: string;
  date: string;
  reason?: string;
};

type AvailabilityOverride = {
  id: string;
  date: string;
  isClosed: boolean;
  startTime: string | null;
  endTime: string | null;
  note: string | null;
};

function parseDateLabel(dateStr: string) {
  // dateStr is "YYYY-MM-DD"; parse at noon to avoid timezone shifts in display
  return format(new Date(dateStr + "T12:00:00"), "EEEE d 'de' MMMM", { locale: es });
}

export default function SchedulePage() {
  const [schedule, setSchedule] = useState<DaySchedule[]>([]);
  const [loadingSchedule, setLoadingSchedule] = useState(true);
  const [blockedDates, setBlockedDates] = useState<BlockedDate[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [newBlockDate, setNewBlockDate] = useState("");
  const [newBlockReason, setNewBlockReason] = useState("");
  const [minDate, setMinDate] = useState("");

  // Override state
  const [overrides, setOverrides] = useState<AvailabilityOverride[]>([]);
  const [newOverrideDate, setNewOverrideDate] = useState("");
  const [newOverrideClosed, setNewOverrideClosed] = useState(false);
  const [newOverrideStart, setNewOverrideStart] = useState("10:00");
  const [newOverrideEnd, setNewOverrideEnd] = useState("19:00");
  const [newOverrideNote, setNewOverrideNote] = useState("");
  const [savingOverride, setSavingOverride] = useState(false);

  useEffect(() => {
    // Calculamos "hoy" solo en el cliente para usar el reloj/zona horaria del
    // navegador y evitar desajustes de hidratación con el servidor (UTC).
    const d = new Date();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMinDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);

    Promise.all([
      fetch("/api/admin/schedule").then((r) => r.json()),
      fetch("/api/admin/blocked-dates").then((r) => r.json()),
      fetch("/api/admin/availability-overrides").then((r) => r.json()),
    ]).then(([sched, blocked, ovr]) => {
      setSchedule(sched);
      setBlockedDates(blocked);
      setOverrides(ovr);
      setLoadingSchedule(false);
    });
  }, []);

  const updateDay = (dayOfWeek: number, field: keyof DaySchedule, value: string | boolean) => {
    setSchedule((prev) =>
      prev.map((d) => (d.dayOfWeek === dayOfWeek ? { ...d, [field]: value } : d))
    );
  };

  const saveSchedule = async () => {
    setSaving(true);
    await fetch("/api/admin/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(schedule),
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const addBlockedDate = async () => {
    if (!newBlockDate) return;
    const res = await fetch("/api/admin/blocked-dates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: newBlockDate, reason: newBlockReason }),
    });
    if (res.ok) {
      const created = await res.json();
      setBlockedDates((prev) => [...prev, created]);
      setNewBlockDate("");
      setNewBlockReason("");
    }
  };

  const removeBlockedDate = async (id: string) => {
    await fetch("/api/admin/blocked-dates", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setBlockedDates((prev) => prev.filter((d) => d.id !== id));
  };

  const addOverride = async () => {
    if (!newOverrideDate) return;
    if (!newOverrideClosed && (!newOverrideStart || !newOverrideEnd)) return;
    setSavingOverride(true);
    const res = await fetch("/api/admin/availability-overrides", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: newOverrideDate,
        isClosed: newOverrideClosed,
        startTime: newOverrideClosed ? undefined : newOverrideStart,
        endTime: newOverrideClosed ? undefined : newOverrideEnd,
        note: newOverrideNote || undefined,
      }),
    });
    if (res.ok) {
      const created = await res.json();
      setOverrides((prev) => {
        // upsert: replace if same date exists
        const idx = prev.findIndex((o) => o.date === created.date);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = created;
          return next.sort((a, b) => a.date.localeCompare(b.date));
        }
        return [...prev, created].sort((a, b) => a.date.localeCompare(b.date));
      });
      setNewOverrideDate("");
      setNewOverrideNote("");
      setNewOverrideClosed(false);
      setNewOverrideStart("10:00");
      setNewOverrideEnd("19:00");
    }
    setSavingOverride(false);
  };

  const removeOverride = async (id: string) => {
    await fetch("/api/admin/availability-overrides", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setOverrides((prev) => prev.filter((o) => o.id !== id));
  };

  return (
    <main className="mx-auto max-w-[760px] px-4 pt-1.5 pb-10 lg:mx-0 lg:max-w-[1100px] lg:px-7">
      <div className="max-w-2xl lg:max-w-6xl mx-auto relative z-10">

        <header className="mb-8">
          <h1 className="ui-ptitle mt-1.5">
            horario
          </h1>
          <p className="ui-eyebrow">
              Configura tu disponibilidad
            </p>
        </header>

        {/* En escritorio, dos columnas para que todo quepa sin scroll. */}
        <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
        {/* Horario semanal */}
        <section className="ui-ticket p-4 md:p-6 mb-6 lg:mb-0">
          <h2 className="text-[13px] font-semibold text-salon-olive lowercase mb-1">
            Horario semanal base
          </h2>
          <p className="text-[13px] text-salon-gray mb-5">
            Plantilla recurrente. Los horarios específicos por fecha (abajo) tienen prioridad sobre esta plantilla.
          </p>

          {loadingSchedule ? (
            <div className="text-center py-8 text-salon-gray animate-pulse text-[13px] lowercase">
              Cargando horario...
            </div>
          ) : (
            <div className="space-y-3">
              {schedule.map((day) => (
                <div
                  key={day.dayOfWeek}
                  className={`flex flex-wrap items-center gap-2 p-2.5 sm:flex-nowrap sm:p-3 rounded-xl border transition-all ${
                    day.isDayOff ? "border-transparent bg-ink/[.04] text-soft" : "border-ink/[.1] bg-salon-bg"
                  }`}
                >
                  <Switch
                    checked={!day.isDayOff}
                    onChange={(open) => updateDay(day.dayOfWeek, "isDayOff", !open)}
                    label={`Abrir el ${DAYS[day.dayOfWeek].toLowerCase()}`}
                  />

                  <span className={`font-semibold lowercase text-[13px] sm:text-sm w-16 sm:w-20 shrink-0 ${day.isDayOff ? "text-gray-400" : "text-salon-brown"}`}>
                    {DAYS[day.dayOfWeek]}
                  </span>

                  {!day.isDayOff ? (
                    // En celular las horas bajan a su propio renglón (alineadas con
                    // el nombre del día) para que se lean completas.
                    <div className="flex basis-full items-center gap-1.5 sm:basis-auto sm:flex-1 sm:gap-1 sm:pl-0 min-w-0">
                      <input
                        type="time"
                        value={day.startTime}
                        onChange={(e) => updateDay(day.dayOfWeek, "startTime", e.target.value)}
                        className="ui-input min-w-0 flex-1 px-2 tabular-nums sm:max-w-[150px]"
                      />
                      <span className="text-salon-gray text-[13px] font-medium shrink-0">a</span>
                      <input
                        type="time"
                        value={day.endTime}
                        onChange={(e) => updateDay(day.dayOfWeek, "endTime", e.target.value)}
                        className="ui-input min-w-0 flex-1 px-2 tabular-nums sm:max-w-[150px]"
                      />
                    </div>
                  ) : (
                    <span className="text-gray-400 text-[13px] font-medium lowercase">Día libre</span>
                  )}
                </div>
              ))}
            </div>
          )}

          <button
            onClick={saveSchedule}
            disabled={saving}
            className="ui-btn mt-6 disabled:opacity-50 ui-btn-block"
          >
            {saving ? "Guardando..." : saved ? "¡Guardado!" : "Guardar horario"}
          </button>
        </section>

        <div>
        {/* Horarios específicos por fecha */}
        <section className="ui-ticket p-4 md:p-6 mb-6">
          <h2 className="text-[13px] font-semibold text-salon-lavender lowercase mb-1">
            Horarios específicos por fecha
          </h2>
          <p className="text-[13px] text-salon-gray mb-4">
            Para días con horario distinto al habitual. Sobreescriben el horario semanal en esa fecha concreta.
          </p>

          {/* Add override form */}
          <div className="space-y-3 mb-4">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="date"
                value={newOverrideDate}
                onChange={(e) => setNewOverrideDate(e.target.value)}
                min={minDate}
                className="ui-input min-w-0 flex-1 px-2 tabular-nums"
              />
              <label className="ui-ticket flex items-center gap-2 cursor-pointer px-3 py-2 shrink-0 select-none">
                <input
                  type="checkbox"
                  checked={newOverrideClosed}
                  onChange={(e) => setNewOverrideClosed(e.target.checked)}
                  className="accent-salon-terracotta w-4 h-4"
                />
                <span className="text-[13px] font-semibold lowercase text-salon-gray">Cerrado ese día</span>
              </label>
            </div>

            {!newOverrideClosed && (
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={newOverrideStart}
                  onChange={(e) => setNewOverrideStart(e.target.value)}
                  className="ui-input min-w-0 flex-1 px-2 tabular-nums"
                />
                <span className="text-salon-gray text-[13px] font-medium shrink-0">a</span>
                <input
                  type="time"
                  value={newOverrideEnd}
                  onChange={(e) => setNewOverrideEnd(e.target.value)}
                  className="ui-input min-w-0 flex-1 px-2 tabular-nums"
                />
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="text"
                value={newOverrideNote}
                onChange={(e) => setNewOverrideNote(e.target.value)}
                placeholder="Nota (opcional, ej: cita fuera del salón)"
                className="ui-input min-w-0 flex-1 px-2 tabular-nums"
              />
              <button
                onClick={addOverride}
                disabled={savingOverride || !newOverrideDate}
                className="px-5 py-2 bg-salon-lavender text-white font-semibold text-sm lowercase rounded-lg hover:bg-salon-lavender/80 transition-colors shrink-0 disabled:opacity-40"
              >
                {savingOverride ? "..." : "+"}
              </button>
            </div>
          </div>

          {/* Override list */}
          {overrides.length === 0 ? (
            <p className="text-center text-salon-gray text-[13px] py-4 lowercase">
              Sin horarios específicos programados
            </p>
          ) : (
            <div className="space-y-2">
              {overrides.map((ov) => (
                <div key={ov.id} className="flex items-center justify-between bg-salon-bg rounded-lg px-3 py-2 border border-salon-lavender/20">
                  <div className="flex-1 min-w-0">
                    <span className="font-semibold text-salon-brown text-sm block truncate capitalize">
                      {parseDateLabel(ov.date)}
                    </span>
                    <span className={`text-[13px] font-medium ${ov.isClosed ? "text-salon-terracotta" : "text-salon-olive"}`}>
                      {ov.isClosed ? "Cerrado" : `${ov.startTime} – ${ov.endTime}`}
                    </span>
                    {ov.note && (
                      <span className="text-salon-gray text-[13px] ml-2">— {ov.note}</span>
                    )}
                  </div>
                  <button onClick={() => removeOverride(ov.id)} className="ui-link ml-3 shrink-0 text-[.88rem]">
                    quitar
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Días bloqueados */}
        <section className="ui-ticket p-4 md:p-6">
          <h2 className="text-[13px] font-semibold text-salon-terracotta lowercase mb-1">
            Días bloqueados
          </h2>
          <p className="text-[13px] text-salon-gray mb-4">
            Vacaciones, permisos, imprevistos — estos días no aparecerán disponibles para las clientas.
          </p>

          <div className="flex flex-col sm:flex-row gap-2 mb-4">
            <input
              type="date"
              value={newBlockDate}
              onChange={(e) => setNewBlockDate(e.target.value)}
              min={minDate}
              className="ui-input min-w-0 flex-1 px-2 tabular-nums"
            />
            <input
              type="text"
              value={newBlockReason}
              onChange={(e) => setNewBlockReason(e.target.value)}
              placeholder="Razón (opcional)"
              className="ui-input min-w-0 flex-1 px-2 tabular-nums"
            />
            <button
              onClick={addBlockedDate}
              className="px-5 py-2 bg-salon-terracotta text-white font-semibold text-sm lowercase rounded-lg hover:bg-salon-terracotta/80 transition-colors shrink-0"
            >
              +
            </button>
          </div>

          {blockedDates.length === 0 ? (
            <p className="text-center text-salon-gray text-[13px] py-4 lowercase">
              Sin días bloqueados
            </p>
          ) : (
            <div className="space-y-2">
              {blockedDates.map((bd) => (
                <div key={bd.id} className="flex items-center justify-between bg-salon-bg rounded-lg px-3 py-2 border border-salon-terracotta/20">
                  <div className="flex-1 min-w-0">
                    <span className="font-semibold text-salon-brown text-sm block truncate">
                      {format(new Date(bd.date), "EEEE d 'de' MMMM", { locale: es })}
                    </span>
                    {bd.reason && (
                      <span className="text-salon-gray text-[13px]">— {bd.reason}</span>
                    )}
                  </div>
                  <button onClick={() => removeBlockedDate(bd.id)} className="ui-link ml-3 shrink-0 text-[.88rem]">
                    quitar
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
        </div>
        </div>

      </div>
    </main>
  );
}
