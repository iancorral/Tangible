"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { SensitiveValue } from "@/components/privacy";
import { formatChihuahuaMonthShort, getChihuahuaParts } from "@/lib/timezone";
import { useAdminHref } from "@/components/admin/StudioContext";

type CustomerRow = {
  id: string;
  name: string;
  maskedPhone: string;
  visits: number;
  lastVisit: string | null;
};

export default function CustomersPage() {
  const adminPath = useAdminHref();
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [term, setTerm] = useState("");
  const [loading, setLoading] = useState(true);

  // Search runs on the server so it matches phone digits the masked value hides.
  useEffect(() => {
    let cancelled = false;
    const query = term.trim();

    // Debounced, and the spinner only appears once the request actually starts —
    // flipping it in the effect body would re-render on every keystroke.
    const timeout = setTimeout(() => {
      setLoading(true);
      fetch(`/api/admin/customers?q=${encodeURIComponent(query)}`)
        .then((res) => (res.ok ? res.json() : { customers: [] }))
        .then((data) => {
          if (cancelled) return;
          setCustomers(data.customers ?? []);
          setLoading(false);
        })
        .catch(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [term]);

  const totalVisits = useMemo(
    () => customers.reduce((total, c) => total + c.visits, 0),
    [customers]
  );

  return (
    <main className="mx-auto max-w-[760px] px-4 pt-1.5 pb-10 lg:mx-0 lg:max-w-[1100px] lg:px-7">

      <div className="max-w-5xl mx-auto relative z-10">
        <header className="mb-8">
          <h1 className="ui-ptitle mt-1.5">
            clientas
          </h1>
          <p className="ui-eyebrow">
              {customers.length} registradas · {totalVisits} citas
            </p>
        </header>

        <div className="mb-5 lg:max-w-md">
          <label htmlFor="customer-search" className="sr-only">
            Buscar clienta por nombre o teléfono
          </label>
          <input
            id="customer-search"
            type="search"
            inputMode="search"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Buscar por nombre o teléfono..."
            className="ui-input"
          />
        </div>

        {loading ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {[...Array(6)].map((_, i) => (
              <div
                key={i}
                className="ui-ticket h-[76px] animate-pulse"
              />
            ))}
          </div>
        ) : customers.length === 0 ? (
          <div className="text-center py-20 border-[1.5px] border-dashed border-salon-gray/20 rounded-[22px]">
            <p className="text-salon-gray font-medium text-sm lowercase">
              {term.trim() ? "Sin resultados" : "Aún no hay clientas"}
            </p>
          </div>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {customers.map((customer) => {
              const lastVisit = customer.lastVisit ? new Date(customer.lastVisit) : null;
              return (
                <li key={customer.id}>
                  <Link
                    href={adminPath(`/customers/${customer.id}`)}
                    className="ui-ticket flex items-center gap-4 p-4"
                  >
                    <div className="w-14 h-14 rounded-xl flex flex-col items-center justify-center border-[1.5px] border-salon-olive/20 bg-salon-bg text-salon-brown shrink-0">
                      {lastVisit ? (
                        <>
                          <span className="text-xs lowercase">
                            {formatChihuahuaMonthShort(lastVisit)}
                          </span>
                          <span className="text-xl font-semibold">
                            {getChihuahuaParts(lastVisit).day}
                          </span>
                        </>
                      ) : (
                        <span className="text-xs lowercase text-salon-gray font-medium text-center leading-tight">
                          Sin<br />citas
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h2 className="ui-name truncate">
                        {customer.name}
                      </h2>
                      <div className="flex items-center gap-2 mt-1">
                        <SensitiveValue className="text-xs text-salon-gray font-medium tabular-nums">
                          {customer.maskedPhone}
                        </SensitiveValue>
                        <span className="text-xs text-salon-gray">·</span>
                        <span className="text-xs text-salon-olive font-medium">
                          {customer.visits} {customer.visits === 1 ? "cita" : "citas"}
                        </span>
                      </div>
                    </div>

                    <span className="text-salon-gray text-lg shrink-0" aria-hidden="true">
                      ›
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
