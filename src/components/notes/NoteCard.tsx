"use client";

import { NOTE_COLORS, formatNoteDay, formatNoteTime, type NoteDTO } from "@/lib/notes";
import { usePrivacy } from "@/components/privacy";
import { LockIcon, PinIcon } from "./icons";

const MAX_VISIBLE_ITEMS = 8;

interface Props {
  note: NoteDTO;
  /** Ya pasó su fecha: papel gris, sin color, para no confundirla con lo que viene. */
  past?: boolean;
  onOpen: () => void;
  onToggleItem: (itemId: string) => void;
  onTogglePin: () => void;
}

/** Papelito de color (maqueta H). */
export default function NoteCard({ note, past = false, onOpen, onToggleItem, onTogglePin }: Props) {
  const { hidden } = usePrivacy();
  const palette = NOTE_COLORS[note.color] ?? NOTE_COLORS.CREAM;
  // Pendientes primero, hechos al final: lo que falta es lo que se busca.
  const items = [...note.items].sort((a, b) => Number(a.done) - Number(b.done));
  const visible = items.slice(0, MAX_VISIBLE_ITEMS);
  const doneCount = note.items.filter((i) => i.done).length;

  return (
    <article
      className={`group relative mb-3 break-inside-avoid rounded-[14px] ${
        past ? "bg-[#EFEBE7] text-soft" : `${palette.card} text-ink shadow-[0_0_0_1px_rgb(42_36_33/.14)]`
      }`}
    >
      {/* La tarjeta completa abre el editor; los controles internos detienen la
          propagación para que palomear un pendiente no lo abra. */}
      <button
        type="button"
        onClick={onOpen}
        className="absolute inset-0 rounded-[14px]"
        aria-label={`Abrir nota ${note.title || "sin título"}`}
      />

      <div className="pointer-events-none relative px-3.5 pb-3 pt-3.5">
        {note.pinned && !past && <p className="text-[.72rem] font-medium text-rose">fijada</p>}
        <div className="flex items-start gap-2">
          {note.title && (
            <h3 className={`min-w-0 flex-1 break-words text-[1.3rem] leading-tight ${past ? "font-medium" : "font-semibold"}`}>
              {note.title}
            </h3>
          )}
          <button
            type="button"
            onClick={onTogglePin}
            aria-label={note.pinned ? "Desfijar nota" : "Fijar nota"}
            aria-pressed={note.pinned}
            className={`pointer-events-auto -mr-2 -mt-2 ml-auto grid h-10 w-10 place-items-center rounded-xl hover:bg-ink/5 ${
              note.pinned ? "text-rose" : "text-soft md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
            }`}
          >
            <PinIcon className="h-[18px] w-[18px]" filled={note.pinned} />
          </button>
        </div>

        {/* Modo privacidad: se tapa el contenido con un marcador fijo, igual que los montos. */}
        {hidden ? (
          <p className="mt-1 text-[.88rem] text-soft" aria-label="Contenido oculto">••••••</p>
        ) : (
          <>
            {note.body && (
              <p className="mt-1 line-clamp-[10] whitespace-pre-line break-words text-[.88rem]">{note.body}</p>
            )}

            {visible.length > 0 && (
              <ul className="mt-1">
                {visible.map((item) => (
                  <li key={item.id}>
                    <label className="pointer-events-auto flex min-h-[36px] cursor-pointer items-center gap-2 text-[.9rem]">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() => onToggleItem(item.id)}
                        className="h-5 w-5 shrink-0 accent-[#8E4560]"
                      />
                      <span className={`break-words leading-snug ${item.done ? "text-soft line-through" : ""}`}>{item.text}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}

            {items.length > MAX_VISIBLE_ITEMS && (
              <p className="mt-1 text-[.82rem] text-soft">+{items.length - MAX_VISIBLE_ITEMS} más</p>
            )}
          </>
        )}

        {(note.startAt || note.items.length > 0) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {note.startAt &&
              (past ? (
                <span className="inline-flex rounded-lg bg-ink/[.07] px-2 py-1 text-[.8rem]">
                  ya pasó · {formatNoteDay(note.startAt)}
                </span>
              ) : (
                <span className="ui-chip ui-st-note h-auto items-start whitespace-normal py-1 leading-snug before:mt-[.4em]">
                  {formatNoteDay(note.startAt)} · {formatNoteTime(note)}
                </span>
              ))}
            {note.blocksSchedule && !past && (
              <span className="ui-chip ui-chip-plain ui-st-off gap-1" title="Este horario no aparece disponible en la web">
                <LockIcon className="h-3 w-3" />
                apartado
              </span>
            )}
            {note.items.length > 0 && (
              <span className="ml-auto text-[.8rem] tabular-nums text-soft">
                {doneCount}/{note.items.length}
              </span>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
