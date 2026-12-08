import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * false al pintar en el servidor y en la primera pasada del navegador; true
 * después. Sirve para pantallas que dependen de "hoy": el servidor de Vercel
 * corre en UTC y de 6 pm a medianoche de Chihuahua ya es el día siguiente.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
