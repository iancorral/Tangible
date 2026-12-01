"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import MuralDecorations from "@/components/layout/MuralDecorations";
import FreeTag from "@/components/admin/FreeTag";
import { PrivacyToggle, SensitiveAmount } from "@/components/privacy";
import { useAdminHref } from "@/components/admin/StudioContext";
import { COLLECTED_METHODS, type CollectedMethod, type MoneySplit, type MoneySummary } from "@/lib/revenue";

type Entry = MoneySplit & {
  id: string;
  date: string;
  dateLabel: string;
  time: string;
  clientName: string;
  services: string[];
};

type RevenueData = {
  period: string;
  offset: number;
  periodLabel: string;
  entries: Entry[];
  summary: MoneySummary;
  completedCount: number;
};

const METHOD_CONFIG: Record<CollectedMethod, { label: string; color: string; border: string; text: string }> = {
  CASH:        { label: "Efectivo",      color: "bg-emerald-50", border: "border-emerald-200", text: "text-emerald-700" },
  TRANSFER:    { label: "Transferencia", color: "bg-blue-50",    border: "border-blue-200",    text: "text-blue-700"    },
  CARD:        { label: "Tarjeta",       color: "bg-violet-50",  border: "border-violet-200",  text: "text-violet-700"  },
  UNSPECIFIED: { label: "Sin método",    color: "bg-gray-50",    border: "border-gray-200",    text: "text-gray-600"    },
};

function RevenueContent() {
  const searchParams = useSearchParams();
  const adminPath = useAdminHref();
  const initialPeriod = (searchParams.get("period") ?? "week") as "week" | "month";

  const [period, setPeriod] = useState<"week" | "month">(initialPeriod);
  // offset: 0 = periodo actual, -1 = anterior, etc. (nunca positivo: no hay futuro).
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<RevenueData | null>(null);

  // Carga derivada: el esqueleto se muestra mientras los datos cargados no
  // correspondan al periodo/offset seleccionado (evita setState síncrono en el efecto).
  const loading = !data || data.period !== period || data.offset !== offset;

  // Cambiar de semana↔mes vuelve al periodo actual.
  const changePeriod = (next: "week" | "month") => {
    setPeriod(next);
    setOffset(0);
  };

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/revenue?period=${period}&offset=${offset}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setData(d);
      });
    return () => {
      cancelled = true;
    };
  }, [period, offset]);

  const entries = data?.entries ?? [];
  const summary = data?.summary;
  const completedCount = data?.completedCount ?? 0;
  const due = entries.filter((e) => e.state === "DUE");
  const upcoming = entries.filter((e) => e.state === "UPCOMING");
  const free = entries.filter((e) => e.state === "FREE");
  const byMethod = COLLECTED_METHODS.map((method) => ({
    method,
    ...METHOD_CONFIG[method],
    entries: entries.filter((e) => e.method === method),
    total: summary?.collected[method] ?? 0,
  })).filter((g) => g.entries.length > 0);

  // Abre la cita en su día con el registro de pago listo.
  const appointmentHref = (e: Entry) => adminPath(`/calendar?date=${e.date}&cobrar=${e.id}`);

  return (
    <main className="min-h-[100dvh] p-4 md:p-10 bg-salon-bg relative">
      <MuralDecorations />
      <div className="max-w-2xl lg:max-w-5xl mx-auto relative z-10">

        <header className="mb-8">
          <h1 className="font-title text-2xl sm:text-3xl font-black text-salon-brown uppercase tracking-[0.15em] mb-1">
            Ingresos
          </h1>
          <div className="flex items-center gap-3 opacity-70">
            <div className="h-[2px] w-8 bg-salon-terracotta" />
            <p className="text-xs text-salon-terracotta font-bold tracking-widest uppercase">
              Cobrado y por cobrar
            </p>
          </div>
        </header>

        {/* Period selector */}
        <div className="flex items-center justify-between mb-4">
          <PrivacyToggle />
          <div className="flex gap-1 bg-white border-2 border-salon-olive/20 rounded-2xl p-1 shadow-sm">
            <button
              onClick={() => changePeriod("week")}
              className={`px-4 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-xl transition-all ${period === "week" ? "bg-salon-olive text-white shadow-sm" : "text-salon-gray hover:text-salon-olive"}`}
            >
              Semana
            </button>
            <button
              onClick={() => changePeriod("month")}
              className={`px-4 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-xl transition-all ${period === "month" ? "bg-salon-olive text-white shadow-sm" : "text-salon-gray hover:text-salon-olive"}`}
            >
              Mes
            </button>
          </div>
        </div>

        {/* Historical navigation */}
        <div className="flex items-center justify-between mb-6 bg-white border-2 border-salon-olive/20 rounded-2xl p-1.5 shadow-sm">
          <button
            onClick={() => setOffset((o) => o - 1)}
            aria-label={period === "week" ? "Semana anterior" : "Mes anterior"}
            className="w-9 h-9 flex items-center justify-center rounded-xl text-salon-brown hover:bg-salon-olive/10 transition-all"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>

          <div className="text-center">
            <p className="text-xs font-black text-salon-brown uppercase tracking-widest">
              {data?.periodLabel ?? "—"}
            </p>
            {offset !== 0 && (
              <button
                onClick={() => setOffset(0)}
                className="text-[9px] font-bold text-salon-terracotta uppercase tracking-wider hover:underline"
              >
                Volver al actual
              </button>
            )}
          </div>

          <button
            onClick={() => setOffset((o) => Math.min(o + 1, 0))}
            disabled={offset >= 0}
            aria-label={period === "week" ? "Semana siguiente" : "Mes siguiente"}
            className="w-9 h-9 flex items-center justify-center rounded-xl text-salon-brown hover:bg-salon-olive/10 transition-all disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
        </div>

        {loading || !summary ? (
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="bg-white rounded-2xl border-2 border-salon-olive/10 p-5 animate-pulse h-36" />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="text-center py-16 text-salon-gray text-xs uppercase tracking-widest">
            Sin citas en este período
          </div>
        ) : (
          <>
            {/* Lo que ya entró, separado de lo que falta. */}
            <section className="mb-4 bg-white rounded-2xl border-2 border-salon-olive/30 shadow-sm px-5 py-4" data-testid="revenue-collected">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-salon-gray">Cobrado</p>
                  <p className="text-[10px] text-salon-gray font-medium mt-0.5">Dinero que ya recibiste</p>
                </div>
                <SensitiveAmount value={summary.collectedTotal} className="text-3xl font-black text-salon-olive" />
              </div>
              <div className="flex gap-x-4 gap-y-1 mt-3 flex-wrap">
                {COLLECTED_METHODS.map((method) =>
                  summary.collected[method] > 0 ? (
                    <span key={method} className={`text-[11px] font-bold ${METHOD_CONFIG[method].text}`}>
                      {METHOD_CONFIG[method].label}: <SensitiveAmount value={summary.collected[method]} />
                    </span>
                  ) : null
                )}
              </div>
            </section>

            <div className="mb-6 grid grid-cols-2 gap-3">
              <div className="bg-white rounded-2xl border-2 border-salon-mustard-200 px-4 py-3">
                <p className="text-[10px] font-black uppercase tracking-widest text-salon-mustard-700">Por cobrar</p>
                <SensitiveAmount value={summary.due} className="block text-xl font-black text-salon-mustard-700 mt-1" />
                <p className="text-[10px] text-salon-gray font-medium">
                  {summary.dueCount} cita{summary.dueCount !== 1 ? "s" : ""} ya pasada{summary.dueCount !== 1 ? "s" : ""}
                </p>
              </div>
              <div className="bg-white rounded-2xl border-2 border-salon-olive/15 px-4 py-3">
                <p className="text-[10px] font-black uppercase tracking-widest text-salon-gray">Por venir</p>
                <SensitiveAmount value={summary.upcoming} className="block text-xl font-black text-salon-brown mt-1" />
                <p className="text-[10px] text-salon-gray font-medium">
                  {summary.upcomingCount} cita{summary.upcomingCount !== 1 ? "s" : ""} agendada{summary.upcomingCount !== 1 ? "s" : ""}
                </p>
              </div>
            </div>

            {due.length > 0 && (
              <section className="mb-6 rounded-2xl border-2 border-salon-mustard-200 bg-salon-mustard-50 overflow-hidden" data-testid="revenue-due">
                <div className="px-5 py-3 border-b border-salon-mustard-200">
                  <p className="text-xs font-black uppercase tracking-widest text-salon-mustard-700">Falta registrar el pago</p>
                  <p className="text-[10px] text-salon-gray font-medium mt-0.5">Toca una cita para abrirla y registrar cómo te pagaron</p>
                </div>
                <ul className="divide-y divide-white/70">
                  {due.map((e) => (
                    <li key={e.id}>
                      <Link
                        href={appointmentHref(e)}
                        className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-white/60 active:bg-white transition-colors"
                        data-testid="revenue-due-entry"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-salon-brown truncate">{e.clientName}</p>
                          <p className="text-[11px] text-salon-gray font-medium capitalize truncate">
                            {e.dateLabel} · {e.time}
                            {e.services.length > 0 && <span className="normal-case"> · {e.services.join(", ")}</span>}
                          </p>
                          {e.collected > 0 && (
                            <p className="text-[10px] text-blue-700 font-bold mt-0.5">
                              Anticipo recibido: <SensitiveAmount value={e.collected} />
                            </p>
                          )}
                        </div>
                        <span className="flex items-center gap-2 shrink-0">
                          <SensitiveAmount value={e.outstanding} className="text-sm font-black text-salon-mustard-700" />
                          <span aria-hidden className="text-salon-mustard-700">›</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Cobrado por forma de pago, lado a lado en escritorio. */}
            <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
              {byMethod.map(({ method, label, color, border, text, entries: list, total }) => (
                <section key={method} className={`rounded-2xl border-2 ${border} ${color} overflow-hidden`}>
                  <div className={`flex items-center justify-between px-5 py-3 border-b ${border}`}>
                    <span className={`text-xs font-black uppercase tracking-widest ${text}`}>{label}</span>
                    <SensitiveAmount value={total} className={`text-base font-black ${text}`} />
                  </div>
                  <ul className="divide-y divide-white/60">
                    {list.map((e) => (
                      <li key={e.id} className="flex items-center justify-between gap-3 px-5 py-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-salon-brown capitalize truncate">{e.dateLabel} · {e.time}</p>
                          <p className="text-[11px] text-salon-gray font-medium truncate">{e.clientName}</p>
                        </div>
                        <span className="flex items-center gap-2 shrink-0">
                          {e.outstanding > 0 && (
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">Anticipo</span>
                          )}
                          <SensitiveAmount value={e.collected} className="text-sm font-black text-salon-brown" />
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>

            {upcoming.length > 0 && (
              <section className="mt-6 rounded-2xl border-2 border-salon-olive/15 bg-white overflow-hidden">
                <div className="flex items-center justify-between px-5 py-3 border-b border-salon-olive/15">
                  <span className="text-xs font-black uppercase tracking-widest text-salon-gray">Por venir</span>
                  <SensitiveAmount value={summary.upcoming} className="text-base font-black text-salon-brown" />
                </div>
                <ul className="divide-y divide-salon-olive/10">
                  {upcoming.map((e) => (
                    <li key={e.id}>
                      <Link href={appointmentHref(e)} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-salon-olive/5 transition-colors">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-salon-brown capitalize truncate">{e.dateLabel} · {e.time}</p>
                          <p className="text-[11px] text-salon-gray font-medium truncate">{e.clientName}</p>
                        </div>
                        <SensitiveAmount value={e.outstanding} className="text-sm font-black text-salon-gray shrink-0" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {free.length > 0 && (
              <section className="mt-6 rounded-2xl border-2 border-salon-lavender/30 bg-salon-lavender/10 overflow-hidden">
                <div className="flex items-center justify-between px-5 py-3 border-b border-salon-lavender/30">
                  <span className="text-xs font-black uppercase tracking-widest text-salon-lavender">Gratis</span>
                  <span className="text-xs font-black uppercase tracking-widest text-salon-lavender">
                    {free.length} cita{free.length !== 1 ? "s" : ""}
                  </span>
                </div>
                <ul className="divide-y divide-white/60">
                  {free.map((e) => (
                    <li key={e.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-salon-brown capitalize truncate">{e.dateLabel} · {e.time}</p>
                        <p className="text-[11px] text-salon-gray font-medium truncate">{e.clientName}</p>
                      </div>
                      <FreeTag className="shrink-0" />
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Lo que valen todas las citas del periodo. Counts are not
                sensitive, so they stay visible while privacy mode is on. */}
            <div className="mt-6 bg-white rounded-2xl border-2 border-salon-olive/20 shadow-sm px-5 py-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-widest text-salon-gray">Total del periodo</p>
                <p className="text-[10px] text-salon-gray font-medium mt-0.5">
                  {completedCount} cita{completedCount !== 1 ? "s" : ""}, sin contar canceladas
                  {summary.freeCount > 0 && ` · ${summary.freeCount} gratis`}
                  {" · cobrado + por cobrar + por venir"}
                </p>
              </div>
              <SensitiveAmount value={summary.expectedTotal} className="text-xl font-black text-salon-brown shrink-0" />
            </div>
          </>
        )}
      </div>
    </main>
  );
}

export default function RevenuePage() {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-salon-bg" />}>
      <RevenueContent />
    </Suspense>
  );
}
