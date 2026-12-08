"use client";

export type DayOverviewAppointment = {
  startMinutes: number;
  endMinutes: number;
  clientName: string;
  startLabel: string;
  endLabel: string;
};

interface Props {
  selectedTime: string;
  onSelect: (time: string) => void;
  dayAppointments: DayOverviewAppointment[];
  durationMinutes: number;
}

const START = 6 * 60;  
const END = 22 * 60;  

function label(mins: number) {
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

export default function AdminTimeGrid({ selectedTime, onSelect, dayAppointments, durationMinutes }: Props) {
  const slots: string[] = [];
  for (let m = START; m < END; m += 30) slots.push(label(m));

  return (
    <div className="grid grid-cols-4 gap-2">
      {slots.map((t) => {
        const [h, m] = t.split(":").map(Number);
        const start = h * 60 + m;
        const end = start + durationMinutes;
        const conflict = dayAppointments.find((a) => start < a.endMinutes && end > a.startMinutes);
        const selected = selectedTime === t;

        return (
          <button
            key={t}
            type="button"
            onClick={() => onSelect(t)}
            title={conflict ? `Se cruza con ${conflict.clientName} (${conflict.startLabel}-${conflict.endLabel})` : undefined}
            aria-pressed={selected}
            className={`relative min-h-[48px] rounded-xl text-[.95rem] tabular-nums ${
              selected
                ? "bg-ink text-paper"
                : conflict
                ? "ui-st-pend"
                : "bg-salon-bg text-ink shadow-[inset_0_0_0_1.5px_rgb(42_36_33/.14)] hover:bg-ink/[.04]"
            }`}
          >
            {t}
            {conflict && !selected && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#E9A825]" aria-hidden="true" />
            )}
          </button>
        );
      })}
    </div>
  );
}