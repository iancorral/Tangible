const MAX_DOTS = 8;

// Ancho para 2, 3 o 4 bolitas por fila (6px + 3px de separación).
const ROW_WIDTH: Record<number, string> = { 2: "w-[15px]", 3: "w-[24px]", 4: "w-[33px]" };

// "+" dibujado: como texto no quedaba alineado con las bolitas.
const PLUS =
  "relative h-1.5 w-1.5 before:absolute before:inset-x-0 before:top-1/2 before:h-[1.5px] before:-translate-y-1/2 before:bg-current after:absolute after:inset-y-0 after:left-1/2 after:w-[1.5px] after:-translate-x-1/2 after:bg-current";

const TONES: Record<string, string> = { PAID: "bg-[#3FA463]", PARTIAL: "bg-[#3D7FE0]" };
const PENDING_TONE = "bg-[#E9A825]";
const NOTE_TONE = "bg-[#A361DC]";

type Props = {
  appointments: { id: string; paymentStatus: string }[];
  /** Solicitudes del sitio que todavía apartan su horario. */
  requests: { id: string }[];
  hasNotes: boolean;
  selected: boolean;
  past: boolean;
};

/**
 * Citas de un día en el calendario: una bolita por cita, con el color de su
 * pago; hueca si está por confirmar. De 4 en adelante van en dos filas para que
 * un día cargado se note sin contar; si ni así caben, la última es un "+".
 */
export default function DayDots({ appointments, requests, hasNotes, selected, past }: Props) {
  const count = appointments.length + requests.length;
  const busy = count > 3;
  const overflow = count > MAX_DOTS;
  const ring = selected && !busy ? "shadow-[0_0_0_1.5px_rgb(42_36_33)]" : "";
  const size = busy ? "h-1.5 w-1.5" : "h-2 w-2";

  const all = [
    ...appointments.map((a) => (
      <i
        key={a.id}
        data-dot="appointment"
        className={`${size} rounded-full ${past && !selected ? "bg-ink/15" : (TONES[a.paymentStatus] ?? PENDING_TONE)} ${ring}`}
      />
    )),
    ...requests.map((r) => <i key={r.id} data-dot="request" className={`${size} rounded-full border-[1.5px] border-current`} />),
  ];
  const dots = overflow ? all.slice(0, MAX_DOTS - 1) : all;

  // Alto fijo de dos filas: así los números de todos los días quedan a la misma altura.
  return (
    <span className="flex h-[15px] items-start gap-[3px]" aria-hidden="true">
      {busy ? (
        <span className={`flex flex-wrap justify-center gap-[3px] ${ROW_WIDTH[Math.ceil(Math.min(count, MAX_DOTS) / 2)]}`}>
          {dots}
          {overflow && <i data-dot="more" className={PLUS} />}
        </span>
      ) : (
        dots
      )}
      {hasNotes && <i className={`${size} rounded-full ${NOTE_TONE} ${ring}`} />}
    </span>
  );
}
