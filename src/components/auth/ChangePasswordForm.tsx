"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import StudioMark from "@/components/brand/StudioMark";
import { PASSWORD_MIN_LENGTH } from "@/lib/password-policy";

interface Props {
  /** Sigue con la contraseña temporal (cambia el texto, no bloquea nada). */
  forced: boolean;
  firstName: string;
  email: string;
  brand: { slug: string; name: string; shortName: string };
  /** A dónde volver si el cambio es voluntario. */
  backHref: string;
}

const inputClass = "ui-input";
const labelClass = "ui-label";

export default function ChangePasswordForm({ forced, firstName, email, brand, backHref }: Props) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    const form = new FormData(e.currentTarget);
    const body = {
      current: String(form.get("current") ?? ""),
      next: String(form.get("next") ?? ""),
      confirm: String(form.get("confirm") ?? ""),
    };
    if (body.next.length < PASSWORD_MIN_LENGTH) {
      setError(`La nueva contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`);
      return;
    }
    if (body.next !== body.confirm) {
      setError("Las contraseñas nuevas no coinciden");
      return;
    }

    setSaving(true);
    let res: Response;
    try {
      res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch {
      setError("No hay conexión. Revisa tu internet y vuelve a intentarlo.");
      setSaving(false);
      return;
    }

    if (!res.ok) {
      const data: { error?: string } = await res.json().catch(() => ({}));
      setError(data.error ?? "No se pudo cambiar la contraseña.");
      setSaving(false);
      return;
    }

    // El cambio cierra las sesiones abiertas con la contraseña anterior (en
    // otros dispositivos). Esta se renueva sola con la nueva para no sacarla.
    const renewed = await signIn("credentials", { email, password: body.next, redirect: false });
    router.replace(renewed?.ok ? backHref : "/login?cambiada=1");
    router.refresh();
  };

  return (
    <main className="panel flex min-h-[100dvh] items-center justify-center bg-salon-bg p-5">
      <div className="ui-ticket w-full max-w-sm px-6 pb-7 pt-6">
        <div className="text-center mb-6">
          <StudioMark slug={brand.slug} name={brand.name} size={72} className="mx-auto" />
          <h1 className="ui-name mt-4 text-[1.5rem]">
            {forced ? `Hola, ${firstName}` : "Cambiar contraseña"}
          </h1>
          <p className="mt-1 text-[.9rem] leading-relaxed text-soft">
            {forced
              ? "Estás usando una contraseña temporal. Elige una tuya para que tu panel sea privado: solo tú la sabrás."
              : "Al guardarla se cerrarán las sesiones abiertas en otros dispositivos."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="current" className={labelClass}>
              {forced ? "Contraseña temporal" : "Contraseña actual"}
            </label>
            <input id="current" name="current" type="password" required autoComplete="current-password" className={inputClass} />
          </div>
          <div>
            <label htmlFor="next" className={labelClass}>Nueva contraseña</label>
            <input
              id="next"
              name="next"
              type="password"
              required
              minLength={PASSWORD_MIN_LENGTH}
              autoComplete="new-password"
              className={inputClass}
              placeholder={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres`}
            />
          </div>
          <div>
            <label htmlFor="confirm" className={labelClass}>Repite la nueva</label>
            <input id="confirm" name="confirm" type="password" required autoComplete="new-password" className={inputClass} />
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-center text-[.9rem] text-red-800">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="ui-btn ui-btn-block mt-2"
          >
            {saving ? "guardando…" : "Guardar contraseña"}
          </button>
        </form>

        <Link href={backHref} className="ui-link mx-auto mt-4 flex w-fit">
          {forced ? "Ahora no, volver al panel" : "← Volver al panel"}
        </Link>
      </div>
    </main>
  );
}
