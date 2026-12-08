"use client";

import { useState, useEffect } from "react";
import { SensitiveAmount } from "@/components/privacy";
import { useAdminHref } from "@/components/admin/StudioContext";

type Metrics = {
  period: string;
  totalConfirmed: number;
  totalCancelled: number;
  freeCount: number;
  chargedCount: number;
  collected: number;
  due: number;
  dueCount: number;
  upcoming: number;
  avgTicket: number;
  topService: { name: string; count: number } | null;
  avgDuration: number;
};

/**
 * Resumen de la semana o el mes como un ticket de caja (maqueta H): renglones
 * con puntos guía y el total cobrado al final.
 * "row" ocupa el ancho de la pantalla; "rail" va en la columna lateral.
 */
export default function MetricsDashboard({ layout = "row" }: { layout?: "row" | "rail" }) {
  const adminPath = useAdminHref();
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [period, setPeriod] = useState<"week" | "month">("week");

  const loading = !metrics || metrics.period !== period;

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/metrics?period=${period}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setMetrics(data);
      });
    return () => {
      cancelled = true;
    };
  }, [period]);

  return (
    <section className={layout === "rail" ? "mb-[30px]" : "mb-8"}>
      <header className="mb-3 flex items-center justify-between gap-2.5">
        <h2 className="ui-sec">resumen</h2>
        <div className="ui-seg" role="group" aria-label="Periodo">
          <button onClick={() => setPeriod("week")} aria-pressed={period === "week"}>semana</button>
          <button onClick={() => setPeriod("month")} aria-pressed={period === "month"}>mes</button>
        </div>
      </header>

      {loading ? (
        <div className="ui-ticket h-[260px] animate-pulse" />
      ) : metrics ? (
        <div className="ui-ticket px-[18px] pb-3.5 pt-[18px]">
          <Row label="citas">
            {metrics.totalConfirmed}
          </Row>
          {metrics.totalCancelled > 0 && <Row label="canceladas">{metrics.totalCancelled}</Row>}
          {metrics.freeCount > 0 && <Row label="gratis">{metrics.freeCount}</Row>}
          <Row label="ticket promedio">
            {metrics.chargedCount > 0 ? <SensitiveAmount value={metrics.avgTicket} /> : "sin datos"}
          </Row>
          <Row label="lo más pedido">
            {metrics.topService ? (
              <span className="inline-block max-w-[11rem] truncate align-bottom">{metrics.topService.name}</span>
            ) : (
              "sin datos"
            )}
          </Row>
          {metrics.due > 0 && (
            <Row label={<span className="text-[#6B4B08]">por cobrar</span>}>
              <SensitiveAmount value={metrics.due} />
            </Row>
          )}
          <div className="ui-leader ui-total">
            <span>cobrado</span>
            <i />
            <SensitiveAmount value={metrics.collected} className="text-[1.9rem] font-medium leading-none" />
          </div>
          <a href={adminPath(`/revenue?period=${period}`)} className="ui-link mt-1 text-[.88rem]">
            ver desglose →
          </a>
        </div>
      ) : null}
    </section>
  );
}

function Row({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="ui-leader border-t border-ink/[.07] py-[5px] first:border-t-0">
      <span>{label}</span>
      <i />
      <b className="ui-money font-normal">{children}</b>
    </div>
  );
}
