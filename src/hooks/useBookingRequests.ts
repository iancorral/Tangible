"use client";

import { useCallback, useEffect, useState } from "react";
import type { BookingRequestDTO } from "@/lib/booking-requests";

export type Answer = "confirm" | "reject";
export type AnsweredRequest = BookingRequestDTO & { answer?: Answer };

/**
 * Solicitudes del sitio por contestar. Las contestadas se quedan en la lista
 * hasta descartarlas, para poder avisarle a la clienta por WhatsApp.
 */
export function useBookingRequests(enabled: boolean, onConfirmed?: () => void) {
  const [requests, setRequests] = useState<AnsweredRequest[]>([]);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/booking-requests").catch(() => null);
    if (!res?.ok) return;
    const open = (await res.json()) as BookingRequestDTO[];
    setRequests((prev) => [...prev.filter((r) => r.answer), ...open.filter((o) => !prev.some((r) => r.answer && r.id === o.id))]);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial; el estado cambia al llegar la respuesta
    void load();
    // La dueña llega aquí desde WhatsApp con la app ya abierta: se actualiza al volver.
    const onVisible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [enabled, load]);

  /** Devuelve el mensaje de error, o null si se guardó. */
  const answer = useCallback(
    async (id: string, action: Answer): Promise<string | null> => {
      const res = await fetch(`/api/admin/booking-requests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      }).catch(() => null);
      if (!res) return "No hay conexión. Inténtalo de nuevo.";
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        return body.error ?? "No se pudo guardar. Inténtalo de nuevo.";
      }
      setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, answer: action } : r)));
      if (action === "confirm") onConfirmed?.();
      return null;
    },
    [onConfirmed]
  );

  const dismiss = useCallback((id: string) => setRequests((prev) => prev.filter((r) => r.id !== id)), []);

  return { requests, answer, dismiss };
}
