/**
 * Marca visible de un estudio en el panel. Se puede importar en el cliente:
 * solo datos públicos (nada de IDs internos).
 */
export type StudioBrand = {
  slug: string;
  /** "iLoveMe Beauty Salon": títulos y mensajes. */
  name: string;
  /** "iLoveMe": nombre de la app instalada y en los mensajes de WhatsApp. */
  shortName: string;
  /** Logo en /public, o null para el wordmark de texto (Tangible). */
  logoPath: string | null;
  features: { rewards: boolean; publicBooking: boolean };
  /** Nombre de pila de quien inició sesión, para el saludo. */
  firstName: string;
  /** Correo de la cuenta (tarjeta de cuenta de la barra lateral). */
  email: string;
  /** Sigue con la contraseña temporal: el inicio muestra un aviso para cambiarla. */
  temporaryPassword: boolean;
  /** "" en admin.<dominio>, "/admin" en otros hosts (ver lib/admin-path.ts). */
  adminBase: string;
};

/**
 * Cómo se escribe el nombre junto al logo. El logotipo de Tangible va en
 * mayúsculas espaciadas (Boston Angel); cualquier otro estudio conserva la
 * escritura de su marca ("iLoveMe", no "ILOVEME").
 */
export function wordmarkClass(slug: string): string {
  return slug === "tangible"
    ? "font-title uppercase tracking-[0.18em]"
    : "font-sans tracking-normal";
}

/**
 * Íconos, manifest y pantallas de carga. Tangible conserva sus archivos
 * originales (/icons, /splash, /manifest.webmanifest); cualquier otro estudio
 * usa los que genera scripts/brand/generate-studio-assets.mjs en
 * /studios/<slug>/.
 */
export function studioAssets(slug: string) {
  if (slug === "tangible") {
    return {
      manifest: "/manifest.webmanifest",
      // Recorte de la ilustración para el logo circular del panel.
      mark: "/studios/tangible/logo-mark.png",
      // Letras dibujadas por la dueña: encabezado del panel (maqueta H).
      lettering: "/studios/tangible/lettering.webp" as string | null,
      appleTouchIcon: "/icons/apple-touch-icon.png",
      favicon32: "/icons/favicon-32.png",
      favicon16: "/icons/favicon-16.png",
      icon192: "/icons/icon-192.png",
      splash: (w: number, h: number) => `/splash/splash-${w}x${h}.png`,
    };
  }
  const base = `/studios/${slug}`;
  return {
    manifest: `${base}/manifest.webmanifest`,
    mark: `${base}/logo-mark.png`,
    lettering: null as string | null,
    appleTouchIcon: `${base}/apple-touch-icon.png`,
    favicon32: `${base}/favicon-32.png`,
    favicon16: `${base}/favicon-16.png`,
    icon192: `${base}/icon-192.png`,
    splash: (w: number, h: number) => `${base}/splash-${w}x${h}.png`,
  };
}
