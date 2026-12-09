"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSheetClose } from "@/hooks/useSheetClose";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { PrivacyToggle, usePrivacy } from "@/components/privacy";
import { useAdminHref, useStudio } from "@/components/admin/StudioContext";
import { rememberStudio } from "@/lib/studio-hint";
import StudioMark from "@/components/brand/StudioMark";
import { studioAssets } from "@/lib/studio-brand";

/**
 * Estructura del panel (maqueta H).
 *
 * - Celular: encabezado con las letras del estudio y el ojo de privacidad,
 *   barra de cinco pestañas abajo y botón flotante de nueva cita.
 * - Compu (lg+): columna fija de 248px con todo el menú a un clic.
 */

type IconName =
  | "home" | "calendar" | "users" | "note" | "more" | "cash"
  | "award" | "qr" | "clock" | "logout" | "globe" | "key" | "plus";

const PATHS: Record<IconName, React.ReactNode> = {
  home: <path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z" />,
  calendar: <><rect x="4" y="5.5" width="16" height="14.5" rx="3" /><path d="M8 3.5v4M16 3.5v4M4 10h16" /></>,
  users: <><circle cx="9.5" cy="9" r="3.5" /><path d="M3.5 19.5c.6-3.2 3-5 6-5s5.4 1.8 6 5" /><path d="M15.5 5.8a3.2 3.2 0 0 1 0 6.2M17.5 14.8c1.7.6 2.8 2.2 3 4.7" /></>,
  note: <><path d="M6 4h9l4 4v11a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" /><path d="M14.5 4v4.5H19M8.5 12.5h7M8.5 16h5" /></>,
  more: <><circle cx="5.5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="18.5" cy="12" r="1.3" /></>,
  cash: <><rect x="3" y="6.5" width="18" height="11" rx="2.5" /><circle cx="12" cy="12" r="2.5" /></>,
  award: <><rect x="4" y="9" width="16" height="11" rx="2" /><path d="M3.5 9h17M12 9v11M12 9c-2-4-6-4-6-1.5S10 9 12 9zm0 0c2-4 6-4 6-1.5S14 9 12 9z" /></>,
  qr: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><path d="M14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5z" /></>,
  clock: <><circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" /></>,
  logout: <path d="M14.5 6 8.5 12l6 6" />,
  key: <><circle cx="8" cy="15" r="4.5" /><path d="m11.5 11.5 8-8M16 7l2.5 2.5" /></>,
  globe: <path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z" />,
  plus: <path d="M12 5v14M5 12h14" />,
};

function Icon({ name, className = "w-[22px] h-[22px]" }: { name: IconName; className?: string }) {
  return (
    <svg className={`${className} shrink-0`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

type NavItem = { href: string; label: string; icon: IconName; hint?: string; requires?: "rewards" };

const PRIMARY: NavItem[] = [
  { href: "/", label: "inicio", icon: "home" },
  { href: "/calendar", label: "agenda", icon: "calendar" },
  { href: "/revenue", label: "ingresos", icon: "cash" },
  { href: "/notes", label: "notas", icon: "note" },
];

// En el celular estas viven en la hoja "más"; ingresos se usa a diario y
// quedó en las pestañas, clientas se consulta menos.
const BUSINESS: NavItem[] = [
  { href: "/customers", label: "clientas", icon: "users", hint: "historial y contacto" },
  { href: "/rewards", label: "premios", icon: "award", hint: "tarjeta de sellos", requires: "rewards" },
  { href: "/qr", label: "qr de tarjeta", icon: "qr", hint: "y stickers nfc", requires: "rewards" },
  { href: "/schedule", label: "horario", icon: "clock", hint: "semana y días bloqueados" },
];

// Sitio público de reservas (solo el estudio que tiene publicBooking).
const PUBLIC_SITE_URL = process.env.NEXT_PUBLIC_APP_URL || "/";

/** `href` ya armado con la base (p. ej. "/calendar" o "/admin/calendar"). */
function isActive(pathname: string, href: string, homeHref: string) {
  return href === homeHref ? pathname === homeHref : pathname === href || pathname.startsWith(`${href}/`);
}

/** Letras del estudio si las tiene (Tangible); si no, su logo en círculo y el nombre. */
function Brand({ large = false }: { large?: boolean }) {
  const studio = useStudio();
  const lettering = studioAssets(studio.slug).lettering;
  if (lettering) {
    return (
      <Image
        src={lettering}
        alt={studio.shortName}
        width={392}
        height={318}
        priority
        className={large ? "h-[74px] w-auto" : "h-[52px] w-auto"}
      />
    );
  }
  return (
    <span className="flex items-center gap-2.5">
      <StudioMark slug={studio.slug} name={studio.name} size={large ? 48 : 40} />
      <span className="text-[1.05rem] font-semibold text-ink">{studio.shortName}</span>
    </span>
  );
}

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { hidden, toggle } = usePrivacy();
  const studio = useStudio();
  const adminPath = useAdminHref();
  const home = adminPath("/");
  const withBase = (items: NavItem[]) =>
    items
      // Solo las secciones que este estudio tiene encendidas (iLoveMe: sin Premios/QR).
      .filter((item) => !item.requires || studio.features[item.requires])
      .map((item) => ({ ...item, href: adminPath(item.href) }));
  const primary = withBase(PRIMARY);
  const business = withBase(BUSINESS);
  const active = (href: string) => isActive(pathname, href, home);
  const newAppointment = `${adminPath("/calendar")}?new=1`;
  const [moreOpen, setMoreOpen] = useState(false);

  // Cambiar de pantalla cierra la hoja "más".
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMoreOpen(false);
  }

  // Para que el login muestre este logo la próxima vez (ver lib/studio-hint.ts).
  useEffect(() => {
    rememberStudio(studio.slug);
  }, [studio.slug]);

  const logout = async () => {
    // redirect:false + navegación propia: así el destino no depende de
    // NEXTAUTH_URL (que en local puede apuntar a producción).
    await signOut({ redirect: false });
    router.replace(`/login?studio=${studio.slug}`);
    router.refresh();
  };

  const moreActive = business.some((item) => active(item.href));
  // El botón flotante solo donde se agenda: inicio y agenda.
  const showFab = active(home) || active(adminPath("/calendar"));

  return (
    <div className="panel min-h-[100dvh] bg-salon-bg text-ink lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      {/* ── Columna fija (compu) ─────────────────────────────────────── */}
      <aside className="hidden lg:flex sticky top-0 h-[100dvh] flex-col gap-1 border-r border-ink/[.14] bg-paper px-3.5 py-5" aria-label="Menú del panel">
        <Link href={home} className="mx-1.5 mb-1.5 self-start">
          <Brand large />
        </Link>
        <small className="mx-2.5 mb-4 text-[.8rem] text-soft">panel del estudio</small>
        <nav className="grid gap-1" aria-label="Secciones">
          {[...primary, ...business].map((item) => (
            <SideLink key={item.href} item={item} active={active(item.href)} />
          ))}
        </nav>
        <div className="flex-1" />
        <Link href={newAppointment} className="ui-btn ui-btn-block mb-3">
          + nueva cita
        </Link>
        <AccountMenu
          firstName={studio.firstName}
          email={studio.email}
          hidden={hidden}
          onTogglePrivacy={toggle}
          publicSiteUrl={studio.features.publicBooking ? PUBLIC_SITE_URL : null}
          onLogout={logout}
        />
      </aside>

      <div className="min-w-0">
        {/* ── Encabezado ─────────────────────────────────────────────── */}
        <header className="sticky top-0 z-20 flex h-[68px] items-center gap-2 bg-salon-bg pl-3.5 pr-3 lg:h-[76px] lg:px-7">
          <Link href={home} className="lg:hidden" aria-label="Inicio">
            <Brand />
          </Link>
          <span className="flex-1" />
          <PrivacyToggle />
        </header>

        <div className="pb-[calc(72px+40px+env(safe-area-inset-bottom))] lg:pb-0">{children}</div>
      </div>

      {/* ── Botón flotante: nueva cita (celular) ─────────────────────── */}
      {showFab && (
        <Link
          href={newAppointment}
          aria-label="Nueva cita"
          className="ui-btn lg:hidden fixed right-4 z-30 bottom-[calc(72px+16px+env(safe-area-inset-bottom))] shadow-[0_12px_24px_-14px_rgba(42,36,33,.8)]"
        >
          <Icon name="plus" />
          <span>nueva cita</span>
        </Link>
      )}

      {/* ── Pestañas (celular) ───────────────────────────────────────── */}
      <nav
        aria-label="Secciones"
        className="lg:hidden fixed inset-x-0 bottom-0 z-40 grid h-[calc(72px+env(safe-area-inset-bottom))] grid-cols-5 bg-paper px-2 pt-1.5 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_rgba(42,36,33,.14)]"
      >
        {primary.map((item) => (
          <Link key={item.href} href={item.href} aria-current={active(item.href) ? "page" : undefined} className={tabClass(active(item.href))}>
            <Icon name={item.icon} />
            <TabLabel active={active(item.href)}>{item.label}</TabLabel>
          </Link>
        ))}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          className={tabClass(moreActive || moreOpen)}
        >
          <Icon name="more" />
          <TabLabel active={moreActive || moreOpen}>más</TabLabel>
        </button>
      </nav>

      {/* ── Hoja "más" (celular) ─────────────────────────────────────── */}
      {moreOpen && (
        <MoreSheet onClose={() => setMoreOpen(false)}>
          {(close) => (
            <div className="ui-sheet max-w-none pb-[calc(16px+env(safe-area-inset-bottom))]">
              <div className="ui-grab" aria-hidden="true" />
              <div className="px-4 pt-1">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="ui-ptitle text-[1.6rem]">más</h2>
                  <button type="button" className="ui-link" onClick={close}>cerrar ×</button>
                </div>
                <div className="ui-ticket py-1">
                  {business.map((item) => (
                    <Link key={item.href} href={item.href} aria-current={active(item.href) ? "page" : undefined} className={menuRowClass}>
                      <Icon name={item.icon} />
                      <span>{item.label}</span>
                      <small className="ml-auto text-[.8rem] text-soft">{item.hint}</small>
                    </Link>
                  ))}
                  {studio.features.publicBooking && (
                    <a href={PUBLIC_SITE_URL} target="_blank" rel="noopener noreferrer" className={menuRowClass}>
                      <Icon name="globe" />
                      <span>ver el sitio</span>
                      <small className="ml-auto text-[.8rem] text-soft">se abre aparte</small>
                    </a>
                  )}
                  <Link href="/cambiar-contrasena" className={menuRowClass}>
                    <Icon name="key" />
                    <span>cambiar contraseña</span>
                  </Link>
                  <button type="button" onClick={logout} className={`${menuRowClass} text-rose`}>
                    <Icon name="logout" />
                    <span>cerrar sesión</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </MoreSheet>
      )}
    </div>
  );
}

const menuRowClass =
  "flex w-full min-h-[58px] items-center gap-3.5 px-4 text-left text-ink border-t border-dashed border-ink/[.14] first:border-t-0";

function tabClass(active: boolean) {
  return `ui-press grid content-center justify-items-center gap-0.5 rounded-[14px] text-[.78rem] ${
    active ? "bg-petal text-ink" : "text-soft"
  }`;
}

function TabLabel({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <span>
      {active && <span className="mr-0.5 text-rose" aria-hidden="true">*</span>}
      {children}
    </span>
  );
}

/** Hoja "más": baja con animación al cerrarla con la x, el fondo o Esc. */
function MoreSheet({ onClose, children }: { onClose: () => void; children: (close: () => void) => React.ReactNode }) {
  const { closing, close } = useSheetClose(onClose);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  return (
    <div
      data-closing={closing || undefined}
      className="lg:hidden fixed inset-0 z-50 flex items-end"
      role="dialog"
      aria-modal="true"
      aria-label="Más opciones"
    >
      <button type="button" aria-label="Cerrar" className="ui-backdrop" onClick={close} />
      {children(close)}
    </div>
  );
}

function SideLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`ui-press flex min-h-[46px] items-center gap-3 rounded-[14px] px-3 text-[.95rem] ${
        active ? "bg-petal text-ink" : "text-soft hover:bg-ink/[.04] hover:text-ink"
      }`}
    >
      <Icon name={item.icon} />
      <span>
        {active && <span className="mr-0.5 text-rose" aria-hidden="true">*</span>}
        {item.label}
      </span>
    </Link>
  );
}

/**
 * Cuenta de quien inició sesión, abajo de la columna. Las acciones de cuenta
 * (privacidad, contraseña, salir) viven en un menú en lugar de ocupar cuatro
 * renglones fijos que competían con la navegación.
 */
function AccountMenu({
  firstName,
  email,
  hidden,
  onTogglePrivacy,
  publicSiteUrl,
  onLogout,
}: {
  firstName: string;
  email: string;
  hidden: boolean;
  onTogglePrivacy: () => void;
  publicSiteUrl: string | null;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item = "flex w-full min-h-[44px] items-center gap-3 rounded-[10px] px-3 text-left text-[.92rem] text-ink hover:bg-ink/[.05]";

  return (
    <div ref={rootRef} className="relative">
      {open && (
        <div role="menu" aria-label="Tu cuenta" className="ui-ticket absolute bottom-full left-0 right-0 mb-2 p-1.5">
          <button type="button" role="menuitemcheckbox" aria-checked={hidden} onClick={onTogglePrivacy} className={item}>
            <span className="flex-1">ocultar montos</span>
            <span aria-hidden="true" data-on={hidden} className="ui-switch scale-75 origin-right" />
          </button>
          {publicSiteUrl && (
            <a role="menuitem" href={publicSiteUrl} target="_blank" rel="noopener noreferrer" className={item}>
              ver el sitio
            </a>
          )}
          <Link role="menuitem" href="/cambiar-contrasena" className={item}>
            cambiar contraseña
          </Link>
          <div className="my-1 h-px bg-ink/[.08]" />
          <button type="button" role="menuitem" onClick={onLogout} className={`${item} text-rose`}>
            cerrar sesión
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-ink/[.04] ${open ? "bg-ink/[.04]" : ""}`}
      >
        <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-petal text-sm font-semibold text-ink">
          {firstName.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[.9rem] text-ink">{firstName}</span>
          <span className="block truncate text-[.78rem] text-soft">{email}</span>
        </span>
      </button>
    </div>
  );
}
