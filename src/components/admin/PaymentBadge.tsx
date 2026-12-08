type PaymentStatus = "PENDING" | "PARTIAL" | "PAID";
type AppStatus = "CONFIRMED" | "CANCELLED";

interface Props {
  paymentStatus: PaymentStatus;
  appStatus: AppStatus;
  createdByAdmin?: boolean;
  paymentMethod?: string | null;
  /** Courtesy appointment: there is nothing to collect and no method applies. */
  isFree?: boolean;
}

/** Estado de pago → etiqueta y clase de color (maqueta H). */
export const PAYMENT_CHIP: Record<PaymentStatus, { label: string; tone: string }> = {
  PENDING: { label: "pendiente", tone: "ui-st-pend" },
  PARTIAL: { label: "anticipo", tone: "ui-st-dep" },
  PAID: { label: "pagado", tone: "ui-st-paid" },
};

export const METHOD_LABELS: Record<string, string> = {
  CASH: "efectivo",
  CARD: "tarjeta",
  TRANSFER: "transferencia",
};

export default function PaymentBadge({ paymentStatus, appStatus, createdByAdmin, paymentMethod, isFree }: Props) {
  if (appStatus === "CANCELLED") {
    return <span className="ui-chip ui-st-off">cancelada</span>;
  }

  const chip = PAYMENT_CHIP[paymentStatus] ?? PAYMENT_CHIP.PENDING;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {isFree ? (
        <span className="ui-chip ui-st-free">sin cobro</span>
      ) : (
        <span className={`ui-chip ${chip.tone}`}>
          {chip.label}
          {paymentStatus === "PAID" && paymentMethod && METHOD_LABELS[paymentMethod]
            ? ` · ${METHOD_LABELS[paymentMethod]}`
            : ""}
        </span>
      )}
      {/* Casi todas las citas las agenda la dueña; marcar esas era ruido.
          Lo que vale la pena notar es la excepción: una reserva de la web. */}
      {createdByAdmin === false && <span className="ui-chip ui-chip-plain ui-st-off">web</span>}
    </div>
  );
}
