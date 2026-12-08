"use client";

import { useCallback, useState } from "react";
import AppointmentRewards from "./AppointmentRewards";
import { useStudio } from "@/components/admin/StudioContext";
import { SensitiveAmount } from "@/components/privacy";
import Sheet from "./ui/Sheet";
import Switch from "./ui/Switch";

type PaymentStatus = "PENDING" | "PARTIAL" | "PAID";
type PaymentMethod = "CASH" | "CARD" | "TRANSFER";

interface Service {
  id: string;
  name: string;
  price: number;
}

interface Props {
  appointmentId: string;
  clientName: string;
  currentPaymentStatus: PaymentStatus;
  currentPaymentMethod?: string | null;
  currentFinalPrice?: number | null;
  currentDepositPaid?: boolean;
  currentDepositAmount?: number | null;
  services: Service[];
  onClose: () => void;
  onUpdated: (data: {
    paymentStatus: PaymentStatus;
    paymentMethod?: PaymentMethod | null;
    finalPrice?: number | null;
    depositPaid?: boolean;
    depositAmount?: number | null;
  }) => void;
}

const basePrice = (services: Service[]) =>
  services.reduce((a, s) => a + s.price, 0);

/** Empty or unparseable input means "no override", not zero. */
const parseAmount = (value: string): number | null => {
  if (value.trim() === "") return null;
  const parsed = parseFloat(value);
  return Number.isNaN(parsed) ? null : parsed;
};

export default function PaymentModal({
  appointmentId,
  clientName,
  currentPaymentStatus,
  currentPaymentMethod,
  currentFinalPrice,
  currentDepositPaid,
  currentDepositAmount,
  services,
  onClose,
  onUpdated,
}: Props) {
  const studio = useStudio();
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(currentPaymentStatus);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "">(
    (currentPaymentMethod as PaymentMethod) ?? ""
  );
  const [finalPrice, setFinalPrice] = useState(
    currentFinalPrice != null ? String(currentFinalPrice) : ""
  );
  const [depositPaid, setDepositPaid] = useState(currentDepositPaid ?? false);
  const [depositAmount, setDepositAmount] = useState(
    currentDepositAmount != null ? String(currentDepositAmount) : ""
  );
  // A courtesy appointment is stored as an explicit final price of 0, which is
  // what keeps it out of revenue while still counting as an appointment.
  const [isFree, setIsFree] = useState(
    currentFinalPrice != null && Number(currentFinalPrice) === 0
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const base = basePrice(services);

  // Redeeming a reward writes the discounted price server-side; mirroring it
  // here keeps the form honest, so pressing Guardar afterwards saves the
  // discount instead of overwriting it with what was on screen before.
  const applyRewardPrice = useCallback((next: number) => {
    setFinalPrice(String(next));
  }, []);

  const toggleFree = () => {
    const next = !isFree;
    setIsFree(next);
    // Leaving free mode drops the $0 override so the price falls back to the
    // service catalog until the admin enters another one.
    if (!next && parseAmount(finalPrice) === 0) setFinalPrice("");
  };

  const handleSave = async () => {
    setSaving(true);

    // Free appointments settle to a fixed shape: no charge, no method, no deposit.
    const changes = isFree
      ? {
          paymentStatus: "PAID" as PaymentStatus,
          paymentMethod: null,
          finalPrice: 0,
          depositPaid: false,
          depositAmount: null,
        }
      : {
          paymentStatus,
          paymentMethod: paymentMethod || null,
          finalPrice: parseAmount(finalPrice),
          depositPaid,
          depositAmount: parseAmount(depositAmount),
        };

    const res = await fetch(`/api/admin/appointments/${appointmentId}/payment`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });

    if (res.ok) {
      onUpdated(changes);
      onClose();
    } else {
      const body = await res.json().catch(() => ({}));
      setError((body as { error?: string }).error ?? "No se pudo guardar el pago. Intenta de nuevo.");
    }

    setSaving(false);
  };

  const shownTotal = isFree ? 0 : parseAmount(finalPrice) ?? base;

  return (
    <Sheet eyebrow="registro de pago" title={clientName} onClose={onClose} busy={saving} size="sm">
      <div className="ui-lines mb-4">
        {services.map((s) => (
          <div key={s.id} className="ui-leader py-1.5">
            <span className="min-w-0 truncate">{s.name}</span>
            <i />
            <SensitiveAmount value={s.price} className="ui-money" />
          </div>
        ))}
        <div className="ui-leader ui-total">
          <span>total</span>
          <i />
          {isFree ? (
            <b className="text-[1.6rem] font-medium leading-none">gratis</b>
          ) : (
            <SensitiveAmount value={shownTotal} className="text-[2rem] font-medium leading-none ui-money" />
          )}
        </div>
      </div>

      {/* Cita gratis: cuenta como cita, nunca como ingreso */}
      <div className="mb-4 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p>cita gratis</p>
          <p className="text-[.82rem] text-soft">Cortesía o cambio de trabajo: no lleva método de pago.</p>
        </div>
        <Switch checked={isFree} onChange={toggleFree} label="Marcar la cita como gratis" />
      </div>

      {isFree ? (
        <p className="ui-lines mb-4 text-[.9rem] text-soft">
          Se guarda en $0 y sin método. Sigue contando como cita y aparece en la parte de gratis de Ingresos.
        </p>
      ) : (
        <>
          <p className="ui-label">estado</p>
          <div className="ui-choose mb-4">
            {(["PENDING", "PARTIAL", "PAID"] as PaymentStatus[]).map((st) => (
              <button key={st} type="button" aria-pressed={paymentStatus === st} onClick={() => setPaymentStatus(st)}>
                {{ PENDING: "Pendiente", PARTIAL: "Anticipo", PAID: "Pagado" }[st]}
              </button>
            ))}
          </div>

          <p className="ui-label">método</p>
          <div className="ui-choose mb-4">
            {(["CASH", "CARD", "TRANSFER"] as PaymentMethod[]).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={paymentMethod === m}
                onClick={() => setPaymentMethod(m === paymentMethod ? "" : m)}
              >
                {{ CASH: "Efectivo", CARD: "Tarjeta", TRANSFER: "Transferencia" }[m]}
              </button>
            ))}
          </div>

          <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
            <label className="block">
              <span className="ui-label">anticipo ($)</span>
              <input
                type="number"
                inputMode="decimal"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                placeholder="150"
                className="ui-input"
              />
            </label>
            <div className="flex min-h-[50px] items-center gap-2">
              <span className="text-[.9rem] text-soft">{depositPaid ? "ya pagó" : "sin pagar"}</span>
              <Switch checked={depositPaid} onChange={setDepositPaid} label="El anticipo ya se pagó" />
            </div>
          </div>

          <label className="mb-1 block">
            <span className="ui-label">precio final (base ${base})</span>
            <input
              type="number"
              inputMode="decimal"
              value={finalPrice}
              onChange={(e) => setFinalPrice(e.target.value)}
              placeholder={`${base}, vacío = precio base`}
              className="ui-input"
            />
          </label>
          <p className="mb-4 text-[.82rem] text-soft">Cámbialo si el diseño fue más complejo o hubo descuento.</p>
        </>
      )}

      {studio.features.rewards && (
        <AppointmentRewards appointmentId={appointmentId} onFinalPriceChange={applyRewardPrice} />
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-[.9rem] text-red-800">
          {error}
        </p>
      )}

      <button onClick={handleSave} disabled={saving} className="ui-btn ui-btn-block mt-4">
        {saving ? "guardando…" : "Guardar"}
      </button>
    </Sheet>
  );
}
