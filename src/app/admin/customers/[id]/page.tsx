"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAdminHref, useStudio } from "@/components/admin/StudioContext";
import ActivateCardDialog from "@/components/admin/ActivateCardDialog";
import PaymentBadge from "@/components/admin/PaymentBadge";
import FreeTag from "@/components/admin/FreeTag";
import { SensitiveAmount } from "@/components/privacy";
import { getAppointmentAmount, isFreeAmount } from "@/lib/pricing";
import { formatPhone } from "@/lib/phone";
import {
  chihuahuaDateKey,
  formatChihuahuaMonthShort,
  formatChihuahuaTime,
  getChihuahuaParts,
} from "@/lib/timezone";

type Service = { id: string; name: string; price: number; duration: number };

type Appointment = {
  id: string;
  date: string;
  clientName: string;
  status: string;
  services: Service[];
  paymentStatus: string;
  paymentMethod?: string | null;
  finalPrice?: number | null;
  createdByAdmin?: boolean;
};

type Customer = {
  id: string;
  name: string;
  phone: string;
  notes: string | null;
  /** Cuándo abrió su tarjeta de sellos en el celular (null: aún no). */
  joinedAt?: string | null;
};

type Stats = {
  visits: number;
  cancelled: number;
  totalSpent: number;
  lastVisit: string | null;
};

/** The customer that already owns the phone number the owner just typed in. */
type Conflict = { id: string; name: string; visits: number };

export default function CustomerDetailPage() {
  const adminPath = useAdminHref();
  const { features } = useStudio();
  const { id } = useParams<{ id: string }>();
  const [activating, setActivating] = useState(false);

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; message: string } | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [merging, setMerging] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/customers/${id}`);
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    setCustomer(data.customer);
    setAppointments(data.appointments ?? []);
    setStats(data.stats);
    return data.customer as Customer;
  }, [id]);

  useEffect(() => {
    let cancelled = false;

    fetch(`/api/admin/customers/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setCustomer(data.customer);
        setAppointments(data.appointments ?? []);
        setStats(data.stats);
        setName(data.customer.name);
        setPhone(formatPhone(data.customer.phone));
        setNotes(data.customer.notes ?? "");
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setNotFound(true);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const save = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      setSaving(true);
      setStatus(null);

      try {
        const res = await fetch(`/api/admin/customers/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, phone, notes }),
        });
        const data = await res.json();

        if (!res.ok) {
          // A phone that belongs to someone else is not a validation error to
          // retype past: it means there may be two records for one person, and
          // the owner decides whether to join them.
          if (res.status === 409 && data.conflict) setConflict(data.conflict);
          setStatus({ kind: "error", message: data.error ?? "No se pudo guardar" });
          return;
        }

        setCustomer(data);
        setName(data.name);
        setPhone(formatPhone(data.phone));
        setNotes(data.notes ?? "");
        setConflict(null);
        setStatus({ kind: "ok", message: "Cambios guardados" });
      } catch {
        setStatus({ kind: "error", message: "Error de conexión" });
      } finally {
        setSaving(false);
      }
    },
    [id, name, phone, notes]
  );

  const merge = useCallback(async () => {
    if (!conflict) return;
    setMerging(true);
    setStatus(null);

    try {
      const res = await fetch(`/api/admin/customers/${id}/merge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceId: conflict.id }),
      });
      const data = await res.json();

      if (!res.ok) {
        setStatus({ kind: "error", message: data.error ?? "No se pudo unir" });
        return;
      }

      // The merge moved the history and took the phone; the name and notes the
      // owner had typed are still unsaved, so persist them now that they can be.
      const refreshed = await load();
      setName(refreshed.name);
      setPhone(formatPhone(refreshed.phone));
      setNotes(refreshed.notes ?? "");
      setConflict(null);
      setStatus({
        kind: "ok",
        message: `Fichas unidas · ${data.appointmentsMoved} cita${
          data.appointmentsMoved === 1 ? "" : "s"
        } movida${data.appointmentsMoved === 1 ? "" : "s"}`,
      });
    } catch {
      setStatus({ kind: "error", message: "Error de conexión" });
    } finally {
      setMerging(false);
    }
  }, [conflict, id, load]);

  if (loading) {
    return (
      <main className="mx-auto max-w-[760px] px-4 pt-1.5 pb-10 lg:mx-0 lg:max-w-[1100px] lg:px-7">
        <p className="text-center py-20 text-salon-gray animate-pulse font-medium text-[13px] lowercase">
          Cargando clienta...
        </p>
      </main>
    );
  }

  if (notFound || !customer || !stats) {
    return (
      <main className="mx-auto max-w-[760px] px-4 pt-1.5 pb-10 lg:mx-0 lg:max-w-[1100px] lg:px-7">
        <div className="max-w-2xl mx-auto text-center py-20">
          <p className="text-salon-gray font-medium text-sm lowercase mb-4">
            Clienta no encontrada
          </p>
          <Link
            href={adminPath("/customers")}
            className="text-[13px] text-salon-terracotta font-medium lowercase underline"
          >
            Volver a Clientas
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[760px] px-4 pt-1.5 pb-10 lg:mx-0 lg:max-w-[1100px] lg:px-7">

      <div className="max-w-2xl mx-auto relative z-10">
        <header className="mb-8">
          <Link
            href={adminPath("/customers")}
            className="text-[13px] text-salon-gray font-medium lowercase hover:text-salon-brown mb-4 block"
          >
            ← Volver a Clientas
          </Link>
          <h1 className="ui-name mt-1.5 text-[1.9rem]">
            {customer.name}
          </h1>
          <p className="ui-eyebrow">
              Ficha de clienta
            </p>
        </header>

        <div className="grid grid-cols-3 gap-3 mb-6">
          <div className="ui-ticket p-4">
            <p className="ui-eyebrow mb-1">
              Citas
            </p>
            <p className="text-2xl font-semibold text-salon-olive tabular-nums">{stats.visits}</p>
            {stats.cancelled > 0 && (
              <p className="text-xs text-salon-gray mt-1 font-medium">
                {stats.cancelled} cancelada{stats.cancelled !== 1 ? "s" : ""}
              </p>
            )}
          </div>

          <div className="ui-ticket p-4">
            <p className="ui-eyebrow mb-1">
              Total
            </p>
            <SensitiveAmount
              value={stats.totalSpent}
              className="block text-2xl font-semibold text-salon-brown"
            />
          </div>

          <div className="ui-ticket p-4">
            <p className="ui-eyebrow mb-1">
              Última
            </p>
            {stats.lastVisit ? (
              <p className="text-sm font-semibold text-salon-lavender leading-tight">
                {getChihuahuaParts(new Date(stats.lastVisit)).day}{" "}
                {formatChihuahuaMonthShort(new Date(stats.lastVisit))}
              </p>
            ) : (
              <p className="text-sm text-salon-gray font-medium">—</p>
            )}
          </div>
        </div>

        {/* TARJETA DE SELLOS */}
        {features.rewards && (
          <div className="ui-ticket flex items-center gap-3 px-5 py-4 mb-6">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-salon-brown lowercase">
                Tarjeta de sellos
              </p>
              <p
                className={`text-[13px] font-medium mt-0.5 ${
                  customer.joinedAt ? "text-salon-olive" : "text-salon-gray"
                }`}
              >
                {customer.joinedAt ? "Activa en su celular" : "Aún no la activa"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivating(true)}
              className={`shrink-0 px-4 py-2.5 rounded-xl text-xs font-semibold lowercase transition-colors ${
                customer.joinedAt
                  ? "border-[1.5px] border-salon-brown/20 text-salon-brown hover:bg-salon-brown/5"
                  : "bg-salon-brown text-salon-blush hover:bg-salon-brown/90"
              }`}
            >
              {customer.joinedAt ? "Otro teléfono" : "Activar"}
            </button>
          </div>
        )}

        {activating && (
          <ActivateCardDialog
            customerId={customer.id}
            customerName={customer.name}
            onClose={() => setActivating(false)}
            onActivated={() =>
              setCustomer((current) =>
                current ? { ...current, joinedAt: current.joinedAt ?? new Date().toISOString() } : current
              )
            }
          />
        )}

        {/* DATOS EDITABLES */}
        <form
          onSubmit={save}
          className="ui-ticket p-5 mb-8"
        >
          <h2 className="text-[13px] font-semibold text-salon-olive lowercase mb-4">
            Información
          </h2>

          <div className="space-y-4">
            <div>
              <label
                htmlFor="customer-name"
                className="ui-label"
              >
                Nombre
              </label>
              <input
                id="customer-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={100}
                className="ui-input"
              />
            </div>

            <div>
              <label
                htmlFor="customer-phone"
                className="ui-label"
              >
                Teléfono
              </label>
              <input
                id="customer-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setConflict(null);
                }}
                required
                maxLength={20}
                aria-invalid={conflict !== null}
                aria-describedby={conflict ? "phone-conflict" : undefined}
                className="ui-input tabular-nums"
              />
              <p className="text-xs text-salon-gray mt-1.5 leading-relaxed">
                Es la identidad de la clienta: las citas nuevas se enlazan con este número.
              </p>
            </div>

            <div>
              <label
                htmlFor="customer-notes"
                className="ui-label"
              >
                Notas
              </label>
              <textarea
                id="customer-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={500}
                rows={3}
                placeholder="Alergias, preferencias, lo que quieras recordar..."
                className="ui-input"
              />
            </div>
          </div>

          {conflict && (
            <div
              id="phone-conflict"
              role="alert"
              className="mt-5 bg-salon-terracotta/5 border-[1.5px] border-salon-terracotta/40 rounded-2xl p-4"
            >
              <p className="text-xs font-semibold text-salon-terracotta lowercase mb-2">
                Teléfono duplicado · no se guardó nada
              </p>
              <p className="text-[13px] text-salon-brown leading-relaxed mb-3">
                Ese número ya es de <strong>{conflict.name}</strong>, con {conflict.visits}{" "}
                {conflict.visits === 1 ? "cita" : "citas"}.
              </p>
              <p className="text-[13px] text-salon-gray leading-relaxed mb-4">
                Si es la misma persona, une las dos fichas: sus citas pasan a esta ficha y cada
                una conserva el nombre con el que se agendó. La otra ficha se elimina. Si son dos
                personas distintas, corrige el teléfono.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={merge}
                  disabled={merging}
                  className="px-4 py-2.5 bg-salon-terracotta text-white rounded-xl text-xs font-semibold lowercase transition-transform hover:scale-[1.03] active:scale-[0.97] disabled:opacity-50 disabled:hover:scale-100"
                >
                  {merging ? "Uniendo..." : "Unir las dos fichas"}
                </button>
                <Link
                  href={adminPath(`/customers/${conflict.id}`)}
                  className="ui-btn ui-btn-soft ui-btn-small"
                >
                  Ver la otra ficha
                </Link>
              </div>
            </div>
          )}

          <div className="flex items-center gap-3 mt-5">
            <button
              type="submit"
              disabled={saving || merging}
              className="ui-btn ui-btn-small disabled:opacity-50 disabled:hover:scale-100"
            >
              {saving ? "Guardando..." : "Guardar"}
            </button>

            <p
              role="status"
              aria-live="polite"
              className={`text-xs font-medium lowercase ${
                status?.kind === "error" ? "text-salon-terracotta" : "text-salon-olive"
              }`}
            >
              {status?.message ?? ""}
            </p>
          </div>
        </form>

        {/* HISTORIAL */}
        <h2 className="text-[13px] font-semibold text-salon-olive lowercase mb-3">
          Historial de citas
        </h2>
        <p className="text-xs text-salon-gray font-medium lowercase mb-3">
          Cada cita guarda el nombre con el que se agendó ese día
        </p>

        {appointments.length === 0 ? (
          <div className="ui-empty">
            <p className="text-salon-gray font-medium text-sm lowercase">Sin citas registradas</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {appointments.map((appointment) => {
              const price = getAppointmentAmount(appointment);
              const isFree = isFreeAmount(price);
              const date = new Date(appointment.date);
              const isCancelled = appointment.status === "CANCELLED";

              return (
                <li key={appointment.id}>
                  <Link
                    href={adminPath(`/calendar?date=${chihuahuaDateKey(date)}`)}
                    className={`flex items-center gap-4 bg-white p-4 rounded-2xl border-[1.5px] shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all ${
                      isCancelled ? "border-gray-100 opacity-60" : "border-salon-olive/20"
                    }`}
                  >
                    <div className="w-14 h-14 rounded-xl flex flex-col items-center justify-center font-medium border-[1.5px] border-salon-olive/20 bg-salon-bg text-salon-brown shrink-0">
                      <span className="text-xs lowercase">
                        {formatChihuahuaMonthShort(date)}
                      </span>
                      <span className="text-xl font-semibold">{getChihuahuaParts(date).day}</span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-salon-terracotta font-medium">
                          {formatChihuahuaTime(date)}
                        </span>
                        {isFree ? (
                          <FreeTag className="shrink-0" />
                        ) : (
                          <SensitiveAmount
                            value={price}
                            className="text-sm font-semibold text-salon-brown shrink-0"
                          />
                        )}
                      </div>
                      <p className="text-xs text-salon-gray font-medium truncate mt-0.5">
                        {appointment.services.map((s) => s.name).join(", ")}
                      </p>
                      {appointment.clientName.trim() !== customer.name && (
                        <p className="text-xs text-salon-gray/70 truncate mt-0.5 italic">
                          Agendada como {appointment.clientName.trim()}
                        </p>
                      )}
                      <div className="mt-1.5">
                        <PaymentBadge
                          paymentStatus={
                            (appointment.paymentStatus as "PENDING" | "PARTIAL" | "PAID") ??
                            "PENDING"
                          }
                          appStatus={appointment.status as "CONFIRMED" | "CANCELLED"}
                          createdByAdmin={appointment.createdByAdmin}
                          paymentMethod={appointment.paymentMethod}
                          isFree={isFree}
                        />
                      </div>
                    </div>

                    <span className="text-salon-gray text-lg shrink-0" aria-hidden="true">
                      ›
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
