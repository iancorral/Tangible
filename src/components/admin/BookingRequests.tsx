"use client";

import { useState } from "react";
import { useStudio } from "@/components/admin/StudioContext";
import WhatsAppIcon from "@/components/icons/WhatsAppIcon";
import type { Answer, AnsweredRequest } from "@/hooks/useBookingRequests";
import { holdLabel } from "@/lib/booking-requests";
import { formatChihuahuaDate, formatChihuahuaTime } from "@/lib/timezone";
import { buildConfirmationMessage, buildRequestDeclinedMessage, buildWhatsAppUrl } from "@/lib/whatsapp";

type Props = {
  requests: AnsweredRequest[];
  onAnswer: (id: string, answer: Answer) => Promise<string | null>;
  onDismiss: (id: string) => void;
  className?: string;
};

/** Citas pedidas en el sitio que esperan que la dueña las confirme o rechace. */
export default function BookingRequests({ requests, onAnswer, onDismiss, className = "" }: Props) {
  if (requests.length === 0) return null;
  const waiting = requests.filter((r) => !r.answer).length;

  return (
    <section className={className} data-testid="booking-requests">
      <h2 className="ui-sec mb-3">
        por confirmar{waiting > 0 && <span className="ml-1.5 font-normal tabular-nums text-soft">{waiting}</span>}
      </h2>
      <ul className="space-y-2.5">
        {requests.map((r) => (
          <RequestCard key={r.id} request={r} onAnswer={onAnswer} onDismiss={onDismiss} />
        ))}
      </ul>
    </section>
  );
}

function RequestCard({ request: r, onAnswer, onDismiss }: { request: AnsweredRequest } & Pick<Props, "onAnswer" | "onDismiss">) {
  const studio = useStudio();
  const [saving, setSaving] = useState(false);
  const [askReject, setAskReject] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (answer: Answer) => {
    setSaving(true);
    setError(await onAnswer(r.id, answer));
    setSaving(false);
    setAskReject(false);
  };

  const details = { clientName: r.clientName, studioName: studio.shortName, date: r.date, serviceNames: r.services };
  const message = r.answer === "reject" ? buildRequestDeclinedMessage(details) : buildConfirmationMessage(details);

  return (
    <li className="ui-ticket p-3.5" data-testid="booking-request">
      <div className="flex items-start justify-between gap-3">
        <p className="ui-name min-w-0 break-words">{r.clientName}</p>
        <span className={`ui-chip ui-chip-plain shrink-0 ${r.knownClient ? "ui-st-paid" : "ui-st-off"}`}>
          {r.knownClient ? "ya es clienta" : "nueva"}
        </span>
      </div>
      <p className="text-[.92rem] text-ink">
        {formatChihuahuaDate(new Date(r.date))} · {formatChihuahuaTime(new Date(r.date))}
      </p>
      <p className="text-[.86rem] text-soft">{r.services.join(", ")}</p>

      {error && <p role="alert" className="mt-2 text-[.88rem] text-rose">{error}</p>}

      {r.answer ? (
        <>
          <p role="status" className="mt-2 text-[.88rem] text-ink">
            {r.answer === "confirm" ? "Cita confirmada. Falta avisarle." : "Solicitud rechazada. El horario quedó libre."}
          </p>
          <div className="mt-2.5 flex gap-2">
            <a
              href={buildWhatsAppUrl(r.clientPhone, message)}
              target="_blank"
              rel="noopener noreferrer"
              // Con retraso: quitar el enlace en el mismo toque puede cancelar que abra WhatsApp.
              onClick={() => setTimeout(() => onDismiss(r.id), 800)}
              data-testid="request-notify"
              className="ui-btn ui-btn-wa ui-btn-small flex-1"
            >
              <WhatsAppIcon className="h-[18px] w-[18px]" />
              avisarle
            </a>
            <button type="button" onClick={() => onDismiss(r.id)} className="ui-btn ui-btn-soft ui-btn-small">
              cerrar
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-2 text-[.82rem] text-soft">{holdLabel(r.expiresAt)}</p>
          {askReject ? (
            <div className="mt-2.5 flex items-center gap-2">
              <span className="flex-1 text-[.92rem]">¿Rechazar la solicitud?</span>
              <button type="button" onClick={() => setAskReject(false)} disabled={saving} className="ui-btn ui-btn-soft ui-btn-small">
                no
              </button>
              <button type="button" onClick={() => submit("reject")} disabled={saving} className="ui-btn ui-btn-rose ui-btn-small">
                sí, rechazar
              </button>
            </div>
          ) : (
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={() => submit("confirm")}
                disabled={saving}
                data-testid="request-confirm"
                className="ui-btn ui-btn-small flex-1"
              >
                {saving ? "guardando…" : "confirmar"}
              </button>
              <button type="button" onClick={() => setAskReject(true)} disabled={saving} className="ui-btn ui-btn-soft ui-btn-small">
                rechazar
              </button>
              <a
                href={buildWhatsAppUrl(r.clientPhone, "")}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`WhatsApp de ${r.clientName}`}
                className="ui-btn-wa inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              >
                <WhatsAppIcon className="h-[18px] w-[18px]" />
              </a>
            </div>
          )}
        </>
      )}
    </li>
  );
}
