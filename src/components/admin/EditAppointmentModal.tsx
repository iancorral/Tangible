"use client";

import Sheet from "./ui/Sheet";
import { useState, useEffect } from "react";

type Service = {
  id: string;
  name: string;
  price: number;
  duration: number;
  category: string;
};

interface AppointmentData {
  id: string;
  clientName: string;
  clientPhone: string | null;
  adminNotes?: string | null;
  services: Service[];
  finalPrice?: number | null;
  status: string;
}

interface Props {
  appointment: AppointmentData;
  onClose: () => void;
  onUpdated: (data: {
    services: Service[];
    clientName: string;
    clientPhone: string | null;
    adminNotes?: string | null;
    finalPrice?: number | null;
  }) => void;
  onStatusChange: (status: "CONFIRMED" | "CANCELLED") => void;
}

export default function EditAppointmentModal({
  appointment,
  onClose,
  onUpdated,
  onStatusChange,
}: Props) {
  const isCancelled = appointment.status === "CANCELLED";
  const [step, setStep] = useState<1 | 2>(1);

  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [statusBusy,       setStatusBusy]       = useState(false);

  const [clientName,  setClientName]  = useState(appointment.clientName);
  const [clientPhone, setClientPhone] = useState(appointment.clientPhone ?? "");
  const [adminNotes,  setAdminNotes]  = useState(appointment.adminNotes ?? "");
  const [finalPrice,  setFinalPrice]  = useState(
    appointment.finalPrice != null ? String(appointment.finalPrice) : ""
  );

  const [allServices,        setAllServices]        = useState<Service[]>([]);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(
    appointment.services.map((s) => s.id)
  );

  const [submitting, setSubmitting] = useState(false);
  const [error,      setError]      = useState("");

  useEffect(() => {
    fetch("/api/admin/services").then((r) => r.json()).then(setAllServices);
  }, []);

  const selectedServices = allServices.filter((s) => selectedServiceIds.includes(s.id));
  const totalDuration    = selectedServices.reduce((a, s) => a + s.duration, 0);
  const basePrice        = selectedServices.reduce((a, s) => a + s.price, 0);

  const toggleService = (id: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const handleSubmit = async () => {
    if (!clientName || selectedServiceIds.length === 0) {
      setError("Completa el nombre y al menos un servicio.");
      return;
    }

    setSubmitting(true);
    setError("");

    const payload: Record<string, unknown> = {
      clientName,
      clientPhone,
      serviceIds: selectedServiceIds,
      adminNotes: adminNotes || null,
    };

    // Vacío = precio de catálogo (null); un número = precio acordado.
    const finalPriceNum = parseFloat(finalPrice);
    if (finalPrice.trim() === "") {
      payload.finalPrice = null;
    } else if (!Number.isNaN(finalPriceNum) && finalPriceNum >= 0) {
      payload.finalPrice = finalPriceNum;
    } else {
      setError("El precio debe ser un número mayor o igual a 0.");
      setSubmitting(false);
      return;
    }

    let res: Response;
    try {
      res = await fetch(`/api/admin/appointments/${appointment.id}/edit`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch {
      setError("No hay conexión. Revisa tu internet y vuelve a intentarlo.");
      setSubmitting(false);
      return;
    }

    if (res.ok) {
      const updated = await res.json();
      onUpdated({
        services:    updated.services,
        clientName:  updated.clientName,
        clientPhone: updated.clientPhone,
        adminNotes:  updated.adminNotes,
        finalPrice:  updated.finalPrice,
      });
      onClose();
    } else {
      const data: { error?: string; fields?: Record<string, string> } =
        await res.json().catch(() => ({}));
      setError(Object.values(data.fields ?? {}).join(" · ") || data.error || "Error al guardar los cambios.");
    }

    setSubmitting(false);
  };

  const changeStatus = async (status: "CONFIRMED" | "CANCELLED") => {
    setStatusBusy(true);
    setError("");

    let res: Response;
    try {
      res = await fetch(`/api/appointments/${appointment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
    } catch {
      setError("No hay conexión. Revisa tu internet y vuelve a intentarlo.");
      setStatusBusy(false);
      return;
    }

    if (res.ok) {
      onStatusChange(status);
      onClose();
    } else {
      const data = await res.json().catch(() => ({}));
      setError((data as { error?: string }).error ?? "No se pudo actualizar la cita.");
      setStatusBusy(false);
    }
  };

  const categories = Array.from(new Set(allServices.map((s) => s.category)));

  return (
    <Sheet
      eyebrow={isCancelled ? "cita cancelada" : `editar cita · paso ${step} de 2`}
      title={appointment.clientName}
      onClose={onClose}
      busy={statusBusy || submitting}
    >
      <div className="space-y-5">

          {isCancelled && (
            <div className="ui-lines">
              <p className="text-[13px] font-semibold text-gray-500 lowercase">
                Cita cancelada
              </p>
              <p className="text-[13px] text-salon-gray font-medium mt-1">
                No aparece en próximas ni ocupa disponibilidad. Puedes restaurarla
                si se canceló por error.
              </p>
              <button
                onClick={() => changeStatus("CONFIRMED")}
                disabled={statusBusy}
                className="ui-btn ui-btn-block mt-3"
              >
                {statusBusy ? "Procesando..." : "Restaurar cita"}
              </button>
              {error && (
                <p className="text-[13px] text-red-600 font-medium text-center bg-red-50 py-2 rounded-xl mt-3">
                  {error}
                </p>
              )}
            </div>
          )}

          {step === 1 && (
            <>
              <p className="text-xs text-salon-gray font-medium lowercase">
                Para cambiar fecha u hora: usa el botón &quot;mover&quot; de la agenda.
              </p>

              <div>
                <label className="ui-label">
                  Nombre *
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="ui-input"
                />
              </div>

              <div>
                <label className="ui-label">
                  Teléfono{" "}
                  <span className="text-soft/80">(opcional)</span>
                </label>
                <input
                  type="tel"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  className="ui-input"
                />
                <p className="mt-1 text-[.82rem] text-soft">
                  Vacío = sin WhatsApp para esta cita.
                </p>
              </div>

              <div>
                <label className="ui-label">
                  Precio final (base: ${basePrice})
                </label>
                <input
                  type="number"
                  value={finalPrice}
                  onChange={(e) => setFinalPrice(e.target.value)}
                  placeholder={`${basePrice} (dejar vacío = precio base)`}
                  className="ui-input"
                />
                <p className="mt-1 text-[.82rem] text-soft">
                  Ajusta si el diseño fue más complejo o hubo descuento.
                </p>
              </div>

              <div>
                <label className="ui-label">
                  Notas internas
                </label>
                <textarea
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  rows={2}
                  className="ui-input"
                />
              </div>

              <button
                onClick={() => setStep(2)}
                disabled={!clientName}
                className="ui-btn ui-btn-block"
              >
                Siguiente → Servicios
              </button>

              {!isCancelled && (
                <div className="mt-1 border-t border-dashed border-ink/[.14] pt-4">
                  {error && (
                    <p className="text-[13px] text-red-600 font-medium text-center bg-red-50 py-2 rounded-xl mb-3">
                      {error}
                    </p>
                  )}

                  {confirmingCancel ? (
                    <div className="ui-lines">
                      <p className="text-[13px] font-semibold text-red-700 text-center">
                        ¿Cancelar la cita de {clientName}?
                      </p>
                      <p className="text-[13px] text-red-600/80 font-medium text-center mt-1">
                        Liberará el horario y pasará a Canceladas. Se conserva en el
                        historial y podrás restaurarla después.
                      </p>
                      <div className="flex gap-2 mt-3">
                        <button
                          onClick={() => setConfirmingCancel(false)}
                          disabled={statusBusy}
                          className="ui-btn ui-btn-soft flex-1"
                        >
                          No
                        </button>
                        <button
                          onClick={() => changeStatus("CANCELLED")}
                          disabled={statusBusy}
                          className="ui-btn ui-btn-rose flex-1"
                        >
                          {statusBusy ? "Cancelando..." : "Sí, cancelar"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmingCancel(true)}
                      className="ui-btn ui-btn-soft ui-btn-block text-rose"
                    >
                      Cancelar cita
                    </button>
                  )}
                </div>
              )}
            </>
          )}

  
          {step === 2 && (
            <>
              <p className="text-[13px] text-salon-gray font-medium">
                Agrega, quita o cambia los servicios de{" "}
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
                  <span className="text-[13px] font-semibold text-salon-brown">${basePrice}</span>
                </div>
              )}

              {error && (
                <p className="text-[13px] text-red-500 font-medium text-center bg-red-50 py-2 rounded-xl">
                  {error}
                </p>
              )}

              <div className="flex gap-2">
                <button
                  onClick={() => setStep(1)}
                  className="ui-btn ui-btn-soft flex-1"
                >
                  ← Atrás
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={submitting || selectedServiceIds.length === 0}
                  className="ui-btn flex-1"
                >
                  {submitting ? "Guardando..." : "Guardar cambios"}
                </button>
              </div>
            </>
          )}
      </div>
    </Sheet>
  );
}
