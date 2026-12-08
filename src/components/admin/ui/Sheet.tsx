"use client";

import { useEffect, useId, type ReactNode } from "react";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { useSheetClose } from "@/hooks/useSheetClose";

interface Props {
  title: ReactNode;
  /** Línea chica arriba del título (fecha, paso, etc.). */
  eyebrow?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Ancho máximo en pantallas grandes. */
  size?: "sm" | "md";
  /** Esc y el fondo no cierran mientras se guarda. */
  busy?: boolean;
  zIndex?: string;
}

/**
 * Hoja del panel (maqueta H): sube desde abajo en celular y queda centrada en
 * pantallas grandes. Encabezado con línea chica, nombre y "cerrar ×".
 */
export default function Sheet({ title, eyebrow, onClose, children, size = "md", busy = false, zIndex = "z-50" }: Props) {
  const titleId = useId();
  useBodyScrollLock();
  const { closing, close } = useSheetClose(onClose);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, busy]);

  return (
    <div
      data-closing={closing || undefined}
      className={`fixed inset-0 ${zIndex} flex items-end justify-center sm:items-center sm:p-4`}
    >
      <div className="ui-backdrop" onClick={busy ? undefined : close} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`ui-sheet ${size === "sm" ? "sm:max-w-[440px]" : ""}`}
      >
        <div className="ui-grab" aria-hidden="true" />
        <div className="px-[18px] pb-[calc(22px+env(safe-area-inset-bottom))] pt-1 sm:pt-5">
          <header className="mb-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              {eyebrow && <p className="ui-eyebrow">{eyebrow}</p>}
              <h2 id={titleId} className="text-[1.6rem] font-semibold leading-tight text-ink">
                {title}
              </h2>
            </div>
            <button type="button" onClick={close} disabled={busy} className="ui-link shrink-0 -mt-2">
              cerrar ×
            </button>
          </header>
          {children}
        </div>
      </div>
    </div>
  );
}
