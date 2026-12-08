"use client";

import { useCallback, useEffect, useState } from "react";
import { formatCurrency } from "@/lib/format";
import ActivateCardDialog from "./ActivateCardDialog";

type Blocker = "NO_CUSTOMER" | "CANCELLED" | "FREE" | "REDEEMED";

type State = {
  program: { isActive: boolean; stampsRequired: number; rewardLabel: string };
  customer: { id: string; name: string } | null;
  stamps: number;
  ready: boolean;
  stampGranted: boolean;
  redemption: { amountApplied: number | null; rewardLabel: string } | null;
  previewDiscount: number;
  blocker: Blocker | null;
  canGrant: boolean;
  enrolled: boolean;
};

interface Props {
  appointmentId: string;
  /** Kept in step so saving the payment form does not undo the discount. */
  onFinalPriceChange: (finalPrice: number) => void;
}

const BLOCKER_NOTES: Record<Blocker, string> = {
  NO_CUSTOMER: "Esta cita no tiene teléfono. Agrégalo en la cita para poder sellar.",
  CANCELLED: "Las citas canceladas no dan sello.",
  FREE: "Las citas gratis cuentan como cita, pero no dan sello.",
  REDEEMED: "Esta cita aplicó una recompensa, así que no da sello.",
};

/**
 * Loyalty controls inside the checkout sheet. Deliberately self-contained: it
 * talks to the rewards endpoints only, so the payment form above it keeps
 * exactly the behaviour it had before rewards existed.
 */
export default function AppointmentRewards({ appointmentId, onFinalPriceChange }: Props) {
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activating, setActivating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/rewards/appointment?appointmentId=${appointmentId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setState(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [appointmentId]);

  const toggleStamp = useCallback(async () => {
    if (!state) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/rewards/appointment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId,
          action: state.stampGranted ? "REVOKE" : "GRANT",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo actualizar el sello");
        return;
      }
      setState(data);
    } catch {
      setError("Error de conexión");
    } finally {
      setBusy(false);
    }
  }, [appointmentId, state]);

  const redeem = useCallback(async () => {
    if (!state?.customer) return;
    if (!window.confirm(`¿Aplicar la recompensa de ${state.customer.name} a esta cita?`)) {
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/rewards/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId: state.customer.id, appointmentId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo canjear");
        return;
      }
      // The server already wrote finalPrice; push it into the payment form so a
      // later Guardar does not overwrite the discount with a stale value.
      if (typeof data.finalPrice === "number") onFinalPriceChange(data.finalPrice);

      const refreshed = await fetch(
        `/api/admin/rewards/appointment?appointmentId=${appointmentId}`
      );
      if (refreshed.ok) setState(await refreshed.json());
    } catch {
      setError("Error de conexión");
    } finally {
      setBusy(false);
    }
  }, [appointmentId, state, onFinalPriceChange]);

  const markEnrolled = useCallback(() => {
    setState((current) => (current ? { ...current, enrolled: true } : current));
  }, []);

  // Nothing to say until the program is switched on.
  if (!state || !state.program.isActive) return null;

  const { program, stamps, stampGranted, redemption, blocker } = state;

  return (
    <div className="rounded-[14px] bg-petal px-3.5 py-3">
      <div className="flex items-center justify-between gap-3 mb-2">
        <p className="text-ink">tarjeta de sellos</p>
        {state.customer && (
          <span className="text-[.85rem] text-soft tabular-nums">
            {stamps} / {program.stampsRequired} sellos
          </span>
        )}
      </div>

      {blocker === "NO_CUSTOMER" ? (
        <p className="text-[.88rem] leading-relaxed text-rose">
          {BLOCKER_NOTES.NO_CUSTOMER}
        </p>
      ) : (
        <>
          <div
            className="flex items-center gap-1.5 mb-2.5"
            role="img"
            aria-label={`${stamps} de ${program.stampsRequired} sellos`}
          >
            {Array.from({ length: program.stampsRequired }, (_, i) => (
              <span
                key={i}
                aria-hidden="true"
                className={`h-3.5 w-3.5 rounded-full ${
                  i < stamps ? "bg-polish" : "shadow-[inset_0_0_0_1.5px_rgb(42_36_33/.25)]"
                }`}
              />
            ))}
          </div>

          {redemption ? (
            <p className="leading-relaxed text-[#1D5631]">
              Recompensa aplicada
              {redemption.amountApplied != null && (
                <> · −{formatCurrency(redemption.amountApplied)}</>
              )}
            </p>
          ) : (
            <>
              {blocker ? (
                <p className="text-[.88rem] leading-relaxed text-soft">
                  {BLOCKER_NOTES[blocker]}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={toggleStamp}
                  disabled={busy}
                  className={`ui-btn ui-btn-small ui-btn-block ${stampGranted ? "ui-btn-soft" : ""}`}
                >
                  {stampGranted ? "Quitar el sello de esta cita" : "Dar sello por esta cita"}
                </button>
              )}

              {!blocker && !stampGranted && !state.ready && (
                <p className="mt-2 text-[.82rem] leading-relaxed text-soft">
                  Hoy, al acercar su celular al sticker, le cae el sello. Si se le olvida, se suma al guardar la cita como pagada.
                </p>
              )}

              {state.ready && !stampGranted && !blocker && (
                <button
                  type="button"
                  onClick={redeem}
                  disabled={busy}
                  className="ui-btn ui-btn-rose ui-btn-small ui-btn-block mt-2"
                >
                  Canjear recompensa · −{formatCurrency(state.previewDiscount)}
                </button>
              )}

              {state.ready && stampGranted && (
                <p className="mt-2 text-[.82rem] leading-relaxed text-soft">
                  Tiene la tarjeta llena. Quita el sello de esta cita para poder canjear
                  aquí mismo.
                </p>
              )}
            </>
          )}
        </>
      )}

      {/* Activación de la tarjeta digital (QR + código de respaldo).
          Se puede volver a activar aunque ya esté activada: cambia de
          teléfono, borra cookies, o simplemente no alcanzó a escanear. */}
      {state.customer && (
        <div className="mt-3 border-t border-dashed border-ink/[.14] pt-3">
          {state.enrolled && (
            <p className="mb-2 text-[.85rem] text-[#1D5631]">
              Ya tiene su tarjeta activada
            </p>
          )}
          <button
            type="button"
            onClick={() => setActivating(true)}
            className="ui-btn ui-btn-soft ui-btn-small ui-btn-block"
          >
            {state.enrolled ? "Activar en otro teléfono" : "Activar su tarjeta digital"}
          </button>
        </div>
      )}

      {activating && state.customer && (
        <ActivateCardDialog
          customerId={state.customer.id}
          customerName={state.customer.name}
          onClose={() => setActivating(false)}
          onActivated={markEnrolled}
        />
      )}

      {error && (
        <p role="alert" className="mt-2 text-[.88rem] text-rose">
          {error}
        </p>
      )}
    </div>
  );
}
