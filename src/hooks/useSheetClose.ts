import { useCallback, useEffect, useRef, useState } from "react";

/** Lo que tarda la hoja en bajar; igual que uiSheetOut en globals.css. */
const OUT_MS = 180;

/**
 * Cierre con salida animada: marca la hoja como "cerrando", deja que baje y
 * luego avisa al padre. Si el sistema pide reducir movimiento, cierra al momento.
 */
export function useSheetClose(onClose: () => void) {
  const [closing, setClosing] = useState(false);
  const latest = useRef(onClose);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    latest.current = onClose;
  }, [onClose]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const close = useCallback(() => {
    if (timer.current !== undefined) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      latest.current();
      return;
    }
    setClosing(true);
    timer.current = window.setTimeout(() => latest.current(), OUT_MS);
  }, []);

  return { closing, close };
}
