"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import StudioMark from "@/components/brand/StudioMark";
import { studioAssets } from "@/lib/studio-brand";
import { rememberStudio } from "@/lib/studio-hint";

type LoginBrand = { slug: string; name: string; shortName: string };

// Sin pista del navegador, el login es el de Tangible.
const DEFAULT_BRAND: LoginBrand = { slug: "tangible", name: "Tangible Nails & Art Studio", shortName: "Tangible" };

export default function LoginForm({
  brand,
  homeHref,
  notice,
}: {
  brand: LoginBrand | null;
  homeHref: string;
  notice: string | null;
}) {
  const router = useRouter();
  const shown = brand ?? DEFAULT_BRAND;

  // El login de este estudio queda como el de este dispositivo: si la sesión
  // se cierra, al volver se ve el mismo, no el de otro estudio.
  useEffect(() => {
    if (brand) rememberStudio(brand.slug);
  }, [brand]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const formData = new FormData(e.currentTarget);
    const result = await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirect: false,
    });

    if (result?.error) {
      setError(
        result.error === "too-many-attempts"
          ? "Demasiados intentos. Espera 15 minutos y vuelve a probar."
          : "Credenciales incorrectas"
      );
      setLoading(false);
    } else {
      router.push(homeHref);
    }
  };

  const lettering = studioAssets(shown.slug).lettering;

  return (
    <main className="panel flex min-h-[100dvh] items-center justify-center bg-salon-bg p-5">
      <div className="ui-ticket w-full max-w-sm px-6 pb-7 pt-6">
        <div className="mb-6 text-center">
          {lettering ? (
            <Image src={lettering} alt={shown.shortName} width={392} height={318} priority className="mx-auto h-[96px] w-auto" />
          ) : (
            <>
              <StudioMark slug={shown.slug} name={shown.name} size={84} className="mx-auto mb-3" />
              <h1 className="ui-name text-[1.6rem]">{shown.shortName}</h1>
            </>
          )}
          <p className="ui-eyebrow mt-1">panel del estudio</p>
        </div>

        {notice && (
          <p role="status" className="ui-st-paid mb-4 rounded-xl px-3 py-2 text-center text-[.9rem]">
            {notice}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="ui-label">correo</span>
            <input
              name="email"
              type="email"
              required
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="ui-input"
              placeholder="tu-nombre@correo.com"
            />
          </label>

          <label className="block">
            <span className="ui-label">contraseña</span>
            <input name="password" type="password" required autoComplete="current-password" className="ui-input" />
          </label>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 py-2 text-center text-[.9rem] text-red-800">
              {error}
            </p>
          )}

          <button type="submit" disabled={loading} className="ui-btn ui-btn-block mt-2">
            {loading ? "entrando…" : "Entrar al panel"}
          </button>
        </form>
      </div>
    </main>
  );
}
