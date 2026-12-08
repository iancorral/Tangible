"use client";

import Sheet from "./ui/Sheet";
import { useState, useEffect, useCallback } from "react";
import { format, addDays } from "date-fns";
import { es } from "date-fns/locale";
import AdminTimeGrid, { DayOverviewAppointment } from "@/components/admin/AdminTimeGrid";
import WhatsAppIcon from "@/components/icons/WhatsAppIcon";
import { buildConfirmationMessage, buildWhatsAppUrl } from "@/lib/whatsapp";
import { useStudio } from "@/components/admin/StudioContext";

type Service = {
  id: string;
  name: string;
  price: number;
  duration: number;
  category: string;
};

type PastAppointment = {
  id: string;
  date: string;
  services: Service[];
  status: string;
  paymentStatus: string;
};

type ClientMatch = {
  name: string;
  phone: string | null;
  visits: number;
  lastVisit: string;
};

interface Props {
  onClose: () => void;
  onCreated: () => void;
  preselectedDate?: Date; 
  preselectedTime?: string;
}

export default function CreateAppointmentModal({ onClose, onCreated, preselectedDate, preselectedTime}: Props) {
  const studio = useStudio();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [adminNotes, setAdminNotes] = useState("");
  const [depositAmount, setDepositAmount] = useState("");
  const [depositPaid, setDepositPaid] = useState(false);
  const [pastAppointments, setPastAppointments] = useState<PastAppointment[]>([]);
  const [searchingClient, setSearchingClient] = useState(false);
  const [pastTotal, setPastTotal] = useState(0);
  const [useDeposit, setUseDeposit] = useState(false);

 
  const [clientQuery, setClientQuery] = useState("");
  const [clientMatches, setClientMatches] = useState<ClientMatch[]>([]);
  const [searchingClients, setSearchingClients] = useState(false);
  const [showMatches, setShowMatches] = useState(false);


  const [allServices, setAllServices] = useState<Service[]>([]);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);


  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedTime, setSelectedTime] = useState(preselectedTime ?? "");
  

  const [dayAppointments, setDayAppointments] = useState<DayOverviewAppointment[]>([]);
  const [conflictWith, setConflictWith] = useState<string | null>(null);
  const [checkingConflict, setCheckingConflict] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  
  const [result, setResult] = useState<{
    confirmUrl: string | null;
    isPast: boolean;
    hasPhone: boolean;
  } | null>(null);

  useEffect(() => {
    if (preselectedDate) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- toma la fecha y hora que manda el calendario
      setSelectedDate(format(preselectedDate, "yyyy-MM-dd"));
    }
    if (preselectedTime) {
      setSelectedTime(preselectedTime);
    }
  }, [preselectedDate, preselectedTime]);

  useEffect(() => {
    fetch("/api/admin/services")
      .then((r) => r.json())
      .then(setAllServices);
  }, []);

  const searchClient = useCallback(async (phone: string) => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 7) {
      setPastAppointments([]);
      setPastTotal(0);
      return;
    }
    setSearchingClient(true);
    try {
      const res = await fetch(`/api/admin/clients?phone=${digits}`);
      const data = res.ok ? await res.json() : {};
      setPastAppointments(data.appointments ?? []);
      setPastTotal(data.total ?? 0);

      if ((data.appointments ?? []).length > 0 && !clientName) {
        setClientName(data.appointments[0].clientName);
      }
    } catch {
      // El historial es de ayuda; sin red simplemente no se muestra.
      setPastAppointments([]);
      setPastTotal(0);
    } finally {
      setSearchingClient(false);
    }
  }, [clientName]);

  useEffect(() => {
    const timeout = setTimeout(() => searchClient(clientPhone), 600);
    return () => clearTimeout(timeout);
  }, [clientPhone, searchClient]);

  useEffect(() => {
    const term = clientQuery.trim();
    if (term.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- limpia los resultados al borrar la búsqueda
      setClientMatches([]);
      setSearchingClients(false);
      return;
    }
    setSearchingClients(true);
    const timeout = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/clients?q=${encodeURIComponent(term)}`);
        const data = await res.json();
        setClientMatches(data.clients ?? []);
      } catch {
        setClientMatches([]);
      } finally {
        setSearchingClients(false);
      }
    }, 300);
    return () => clearTimeout(timeout);
  }, [clientQuery]);

  const selectClient = (match: ClientMatch) => {
    setClientName(match.name);
    setClientPhone(match.phone ?? "");
    setClientQuery("");
    setClientMatches([]);
    setShowMatches(false);
  };

  const selectedServices = allServices.filter((s) =>
    selectedServiceIds.includes(s.id)
  );
  const totalDuration = selectedServices.reduce((a, s) => a + s.duration, 0);
  const totalPrice = selectedServices.reduce((a, s) => a + s.price, 0);

  useEffect(() => {
    if (!preselectedTime || !selectedDate || totalDuration === 0) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- revisa choques con la agenda de ese día
    setCheckingConflict(true);
    fetch(`/api/admin/day-overview?date=${selectedDate}`)
      .then((r) => r.json())
      .then((d: { appointments: DayOverviewAppointment[] }) => {
        const [h, m] = preselectedTime.split(":").map(Number);
        const newStart = h * 60 + m;
        const newEnd = newStart + totalDuration;
        const hit = d.appointments.find((a) => newStart < a.endMinutes && newEnd > a.startMinutes);
        setConflictWith(hit ? `${hit.clientName} (${hit.startLabel}–${hit.endLabel})` : null);
        setCheckingConflict(false);
      })
      .catch(() => setCheckingConflict(false));
  }, [preselectedTime, selectedDate, totalDuration]);

  useEffect(() => {
    if (preselectedTime || !selectedDate) return;
    fetch(`/api/admin/day-overview?date=${selectedDate}`)
      .then((r) => r.json())
      .then((d) => setDayAppointments(d.appointments ?? []));
  }, [selectedDate, preselectedTime]);

  const toggleService = (id: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
    setSelectedTime("");
  };

  const handleSubmit = async () => {

    const effectiveTime = preselectedTime || selectedTime;

    if (!clientName || selectedServiceIds.length === 0 || !selectedDate || !effectiveTime) {
      setError("Completa todos los campos requeridos.");
      return;
    }

    setSubmitting(true);
    setError("");

    const [h, m] = effectiveTime.split(":").map(Number);
    const [y, mo, d] = selectedDate.split("-").map(Number);
    
    const { chihuahuaToUTC } = await import("@/lib/timezone");
    const finalDate = chihuahuaToUTC(y, mo, d, h, m);

    const depositAmountNum = depositAmount !== "" ? parseFloat(depositAmount) : NaN;
    const safeDepositAmount =
      useDeposit && !Number.isNaN(depositAmountNum) ? depositAmountNum : undefined;

    const trimmedPhone = clientPhone.trim();

    let res: Response;
    try {
      res = await fetch("/api/admin/appointments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientName,
        clientPhone: trimmedPhone || undefined,
        serviceIds: selectedServiceIds,
        date: finalDate.toISOString(),
        adminNotes: adminNotes || undefined,
        depositAmount: safeDepositAmount,
        depositPaid: useDeposit ? depositPaid : false,
      }),
      });
    } catch {
      // Sin respuesta no se sabe si llegó. Reintentar es seguro: el servidor
      // reconoce la misma cita repetida en pocos minutos y no la duplica.
      setError("No hay conexión o la señal se cortó. Revisa tu internet y vuelve a tocar Agendar — no se duplicará.");
      setSubmitting(false);
      return;
    }

    if (res.ok) {
      const hasPhone = trimmedPhone.length > 0;
      const isPast = finalDate.getTime() < Date.now();

      let confirmUrl: string | null = null;
      if (hasPhone && !isPast) {
        const serviceNames = selectedServices.map((s) => s.name);
        const message = buildConfirmationMessage({
          clientName,
          studioName: studio.shortName,
          date: finalDate,
          serviceNames,
        });
        confirmUrl = buildWhatsAppUrl(trimmedPhone, message);
      }

      setResult({ confirmUrl, isPast, hasPhone });
      onCreated(); 
    } else {
      const data: { error?: string; fields?: Record<string, string> } =
        await res.json().catch(() => ({}));
      // Los mensajes por campo ya vienen en español y dicen qué corregir.
      const fieldMessages = Object.values(data.fields ?? {}).join(" · ");
      setError(
        fieldMessages ||
          data.error ||
          (res.status >= 500
            ? "El servidor tuvo un problema. Espera unos segundos y vuelve a intentarlo."
            : "No se pudo crear la cita.")
      );
    }

    setSubmitting(false);
  };

  const today = new Date();
  const maxDate = addDays(today, 60);
  const maxDateStr = format(maxDate, "yyyy-MM-dd");

  const categories = Array.from(new Set(allServices.map((s) => s.category)));

  if (result) {
    return (
      <Sheet eyebrow={clientName} title={result.confirmUrl ? "cita creada" : "cita registrada"} onClose={onClose}>
          <div className="space-y-5 pt-2 text-center">
            <div className="mx-auto flex h-[84px] w-[84px] items-center justify-center rounded-full bg-[#DFF1E4] text-[#1D5631]">
              <svg className="h-12 w-12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                <path d="M20 6L9 17l-5-5" />
              </svg>
            </div>
            <div>
              <p className="text-soft">
                {result.confirmUrl ? (
                  <>
                    Envía la confirmación a{" "}
                    <span className="text-ink">{clientName.split(" ")[0]}</span>{" "}
                    por WhatsApp.
                  </>
                ) : result.isPast ? (
                  "Cita pasada guardada en el historial. No se envía confirmación de una cita ya ocurrida."
                ) : (
                  "Guardada en la agenda. Sin teléfono, la confirmación por WhatsApp no está disponible."
                )}
              </p>
            </div>

            {result.confirmUrl && (
              <a
                href={result.confirmUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ui-btn ui-btn-wa ui-btn-block"
              >
                <WhatsAppIcon className="h-5 w-5" />
                Enviar confirmación
              </a>
            )}

            <button
              onClick={onClose}
              className="ui-btn ui-btn-soft ui-btn-block"
            >
              Cerrar
            </button>
          </div>
      </Sheet>
    );
  }

  return (
    <Sheet
      eyebrow={`paso ${step} de 3 · ${step === 1 ? "clienta" : step === 2 ? "servicios" : "fecha y hora"}`}
      title="nueva cita"
      onClose={onClose}
      busy={submitting}
    >
      <div className="space-y-5">
          {step === 1 && (
            <>

              <div className="relative">
                <label className="ui-label">
                  Buscar clienta{" "}
                  <span className="text-soft/80">(nombre o teléfono)</span>
                </label>
                <div className="relative">
                  <svg
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-salon-gray pointer-events-none"
                    fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <path d="M21 21l-4.3-4.3" />
                  </svg>
                  <input
                    type="text"
                    value={clientQuery}
                    onChange={(e) => {
                      setClientQuery(e.target.value);
                      setShowMatches(true);
                    }}
                    onFocus={() => setShowMatches(true)}
                    placeholder="Ej: Mel, Melissa, 614..."
                    className="ui-input pl-10"
                  />
                </div>

                {showMatches && clientQuery.trim().length >= 2 && (
                  <div className="mt-2 border-[1.5px] border-salon-olive/20 rounded-2xl bg-white shadow-sm divide-y divide-salon-olive/10 max-h-60 overflow-y-auto">
                    {searchingClients && clientMatches.length === 0 ? (
                      <p className="px-4 py-3 text-[13px] text-salon-gray animate-pulse">
                        Buscando clientas...
                      </p>
                    ) : clientMatches.length > 0 ? (
                      clientMatches.map((m) => {
                        const digits = m.phone?.replace(/\D/g, "") ?? "";
                        const phoneLabel = digits
                          ? `•••${digits.slice(-4)}`
                          : "Sin teléfono";
                        return (
                          <button
                            key={digits ? `p:${digits}` : `n:${m.name.toLowerCase()}`}
                            type="button"
                            onClick={() => selectClient(m)}
                            className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-salon-olive/5 transition-colors"
                          >
                            <span className="text-sm font-medium text-salon-brown truncate mr-2">
                              {m.name}
                            </span>
                            <span className="text-xs font-medium text-salon-gray whitespace-nowrap shrink-0">
                              {phoneLabel} · {m.visits} cita{m.visits !== 1 ? "s" : ""}
                            </span>
                          </button>
                        );
                      })
                    ) : (
                      <p className="px-4 py-3 text-[13px] text-salon-gray">
                        Sin coincidencias. Registra a la clienta nueva abajo.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="ui-label">
                  Teléfono (WhatsApp){" "}
                  <span className="text-soft/80">(opcional)</span>
                </label>
                <input
                  type="tel"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="614 123 4567"
                  className="ui-input"
                />
                {searchingClient ? (
                  <p className="text-xs text-salon-gray mt-1 animate-pulse">
                    Buscando historial...
                  </p>
                ) : (
                  <p className="mt-1 text-[.82rem] text-soft">
                    Déjalo vacío para clientas de mostrador o menores sin contacto. Sin teléfono no habrá WhatsApp.
                  </p>
                )}
              </div>

              {pastAppointments.length > 0 && (
                <div className="bg-salon-blush/25 rounded-2xl p-4 border border-salon-pink/30">
                  <div className="flex justify-between items-center mb-2">
                    <p className="text-xs font-semibold text-salon-brown lowercase">
                      Clienta recurrente
                    </p>
                    <span className="text-xs font-medium text-salon-terracotta bg-salon-terracotta/10 px-2 py-0.5 rounded-full">
                      {pastTotal} cita{pastTotal !== 1 ? 's' : ''} en total
                    </span>
                  </div>
                  <div className="space-y-1">
                    {pastAppointments.map((a) => (
                      <div key={a.id} className="flex justify-between text-[13px] text-salon-gray">
                        <span>{format(new Date(a.date), "d MMM yyyy", { locale: es })}</span>
                        <span className="font-medium text-salon-brown truncate max-w-[180px]">
                          {a.services.map((s: { name: string }) => s.name).join(", ")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="ui-label">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="María García"
                  className="ui-input"
                />
              </div>

              <div>
                <label className="ui-label">
                  Notas internas (no ve la clienta)
                </label>
                <textarea
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="Ej: Le gustan las uñas largas, es alérgica al acrílico..."
                  rows={2}
                  className="ui-input"
                />
              </div>

              {/* Anticipo */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <label className="text-xs font-medium text-salon-terracotta lowercase">
                    Cobrar anticipo
                  </label>
                  <div
                    onClick={() => {
                      setUseDeposit(!useDeposit);
                      if (useDeposit) {
                        setDepositAmount("");
                        setDepositPaid(false);
                      }
                    }}
                    className={`w-10 h-6 rounded-full transition-all cursor-pointer relative ${
                      useDeposit ? "bg-salon-olive" : "bg-gray-200"
                    }`}
                  >
                    <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-all ${
                      useDeposit ? "left-5" : "left-1"
                    }`} />
                  </div>
                </div>

                {useDeposit && (
                  <div className="grid grid-cols-2 gap-3 animate-in fade-in">
                    <div>
                      <input
                        type="number"
                        value={depositAmount}
                        onChange={(e) => setDepositAmount(e.target.value)}
                        placeholder="$150"
                        className="ui-input"
                      />
                      <p className="mt-1 text-[.82rem] text-soft">Monto del anticipo</p>
                    </div>
                    <div className="flex flex-col justify-center">
                      <label
                        onClick={() => setDepositPaid(!depositPaid)}
                        className="flex items-center gap-2 cursor-pointer"
                      >
                        <div className={`w-10 h-6 rounded-full transition-all relative ${
                          depositPaid ? "bg-salon-olive" : "bg-gray-200"
                        }`}>
                          <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-all ${
                            depositPaid ? "left-5" : "left-1"
                          }`} />
                        </div>
                        <span className="text-[13px] font-medium text-salon-brown">
                          {depositPaid ? "Ya pagó" : "Pendiente"}
                        </span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              <button
                onClick={() => setStep(2)}
                disabled={!clientName}
                className="ui-btn ui-btn-block"
              >
                Siguiente → Servicios
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <p className="text-[13px] text-salon-gray font-medium">
                Selecciona uno o más servicios para{" "}
                <span className="text-ink">{clientName}</span>
              </p>

              <div className="space-y-3">
                {categories.map((cat) => (
                  <div key={cat}>
                    <p className="ui-eyebrow mb-1.5">
                      {cat}
                    </p>
                    {allServices
                      .filter((s) => s.category === cat)
                      .map((s) => {
                        const selected = selectedServiceIds.includes(s.id);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => toggleService(s.id)}
                            className={`mb-2 flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-left ${
                              selected ? "bg-ink text-paper" : "bg-salon-bg shadow-[inset_0_0_0_1.5px_rgb(42_36_33/.14)] hover:bg-ink/[.04]"
                            }`}
                          >
                            <span>
                              <span className="block">{s.name}</span>
                              <span className={`block text-[.82rem] ${selected ? "text-paper/75" : "text-soft"}`}>{s.duration} min</span>
                            </span>
                            <span className="ui-money shrink-0">${s.price}</span>
                          </button>
                        );
                      })}
                  </div>
                ))}
              </div>

              {selectedServices.length > 0 && (
                <div className="ui-lines flex justify-between">
                  <span className="text-[13px] font-medium text-salon-brown">
                    {selectedServices.length} servicio(s) · {totalDuration} min
                  </span>
                  <span className="text-[13px] font-semibold text-salon-brown">${totalPrice}</span>
                </div>
              )}

              <div className="flex gap-2">
                <button
                  onClick={() => setStep(1)}
                  className="ui-btn ui-btn-soft flex-1"
                >
                  ← Atrás
                </button>
                <button
                  onClick={() => setStep(3)}
                  disabled={selectedServiceIds.length === 0}
                  className="flex-1 py-3 bg-salon-olive text-white font-semibold text-[13px] lowercase rounded-2xl disabled:opacity-40 hover:bg-salon-olive/90 transition-all"
                >
                  Siguiente → Fecha
                </button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              {preselectedTime ? (
                <>
                  <div className="bg-salon-bg rounded-2xl p-4 border-[1.5px] border-salon-olive/20 text-[13px] space-y-1">
                    <div className="flex justify-between">
                      <span className="text-soft">Clienta</span>
                      <span className="text-ink">{clientName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-soft">Fecha</span>
                      <span className="text-ink">
                        {selectedDate && format(new Date(selectedDate + "T12:00:00"), "d MMM yyyy", { locale: es })} a las {preselectedTime}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-soft">Duración</span>
                      <span className="text-ink">{totalDuration} min</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-soft">Total base</span>
                      <span className="text-ink">${totalPrice}</span>
                    </div>
                  </div>

                  {checkingConflict && (
                    <p className="text-xs text-salon-gray animate-pulse text-center">
                      Verificando disponibilidad...
                    </p>
                  )}

                  {!checkingConflict && conflictWith && (
                    <div className="bg-salon-mustard-50 border border-salon-mustard-200 rounded-xl p-3 text-[13px] text-salon-mustard-700 font-medium flex items-start gap-2">
                      <svg className="w-3.5 h-3.5 shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                        <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
                        <line x1="12" y1="9" x2="12" y2="13"/>
                        <line x1="12" y1="17" x2="12.01" y2="17"/>
                      </svg>
                      Esta hora se cruza con la cita de {conflictWith}. Puedes continuar si lo harás así a propósito.
                    </div>
                  )}

                  {error && (
                    <p className="text-[13px] text-red-500 font-medium text-center bg-red-50 py-2 rounded-xl px-2">
                      {error}
                    </p>
                  )}

                  <div className="flex gap-2">
                    <button
                      onClick={() => setStep(2)}
                      className="ui-btn ui-btn-soft flex-1"
                    >
                      ← Atrás
                    </button>
                    <button
                      onClick={handleSubmit}
                      disabled={submitting}
                      className="ui-btn flex-1"
                    >
                      {submitting ? "Creando..." : "Crear cita"}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="ui-label">
                      Fecha de la cita
                    </label>
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => {
                        setSelectedDate(e.target.value);
                        setSelectedTime("");
                      }}
                      max={maxDateStr}
                      className="ui-input mb-4"
                    />
                  </div>

                  {selectedDate && (
                    <div>
                      <label className="ui-label">
                        Horario disponible
                      </label>
                      
                      <AdminTimeGrid
                        selectedTime={selectedTime}
                        onSelect={setSelectedTime}
                        dayAppointments={dayAppointments}
                        durationMinutes={totalDuration}
                      />
                    </div>
                  )}

                  {selectedDate && selectedTime && (
                    <div className="bg-salon-bg rounded-2xl p-4 border-[1.5px] border-salon-olive/20 text-[13px] space-y-1 mt-4">
                      <div className="flex justify-between">
                        <span className="text-soft">Clienta</span>
                        <span className="text-ink">{clientName}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-soft">Fecha</span>
                        <span className="text-ink">
                          {format(new Date(selectedDate + "T12:00:00"), "d MMM yyyy", { locale: es })} a las {selectedTime}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-soft">Duración</span>
                        <span className="text-ink">{totalDuration} min</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-soft">Total base</span>
                        <span className="text-ink">${totalPrice}</span>
                      </div>
                    </div>
                  )}

                  {error && (
                    <p className="text-[13px] text-red-500 font-medium text-center bg-red-50 py-2 rounded-xl mt-4">
                      {error}
                    </p>
                  )}

                  <div className="flex gap-2 mt-4">
                    <button
                      onClick={() => setStep(2)}
                      className="ui-btn ui-btn-soft flex-1"
                    >
                      ← Atrás
                    </button>
                    <button
                      onClick={handleSubmit}
                      disabled={submitting || !selectedDate || !selectedTime}
                      className="ui-btn flex-1"
                    >
                      {submitting ? "Creando..." : "Crear cita"}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
      </div>
    </Sheet>
  );
}
