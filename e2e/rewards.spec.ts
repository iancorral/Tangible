import { expect, test, type Page } from "@playwright/test";
import { login, watchErrors } from "./helpers";

// La tarjeta de sellos de punta a punta, como pasa en el estudio:
// Tania activa la tarjeta desde la cita, la clienta escribe el código en su
// celular, el sello del día cae solo y abrirla otra vez no da otro.

/** Una cita que empieza ahora (redondeado a 5 min), siempre dentro de la ventana del sticker. */
async function createAppointmentNow(admin: Page, clientName: string, clientPhone: string) {
  const services = (await (await admin.request.get("/api/admin/services")).json()) as { id: string; price: number }[];
  const paid = services.find((s) => s.price > 0);
  if (!paid) throw new Error("El seed no tiene servicios con precio");

  const start = new Date(Math.floor(Date.now() / 300_000) * 300_000);
  const res = await admin.request.post("/api/admin/appointments", {
    data: { clientName, clientPhone, serviceIds: [paid.id], date: start.toISOString() },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  return ((await res.json()) as { id: string }).id;
}

test("la clienta activa su tarjeta y el sello del día cae solo, una sola vez", async ({ page, browser }, info) => {
  const errors = watchErrors(page);
  const mobile = info.project.name === "celular";
  const clientName = mobile ? "Lucía Sellos Celular" : "Lucía Sellos Escritorio";
  const clientPhone = mobile ? "6141110010" : "6141110011";

  await login(page);
  const appointmentId = await createAppointmentNow(page, clientName, clientPhone);

  try {
    // ── Tania: agenda de hoy → registro de pago → activar su tarjeta digital
    await page.goto("/admin/calendar");
    const appt = page.getByTestId("agenda-appt").filter({ hasText: clientName });
    await appt.getByTestId("payment-pill").click();
    await page.getByRole("button", { name: "Activar su tarjeta digital" }).click();
    const code = (await page.getByTestId("claim-code").innerText()).replace(/\s/g, "");
    expect(code).toHaveLength(6);

    // ── La clienta, en su celular: abre la tarjeta (el sticker) y escribe el código
    const phone = await browser.newContext({
      baseURL: new URL(page.url()).origin,
      locale: "es-MX",
      timezoneId: "America/Chihuahua",
    });
    const card = await phone.newPage();
    const cardErrors = watchErrors(card);
    await card.goto("/rewards");
    await expect(card.getByText("Activa tu tarjeta")).toBeVisible();
    for (let i = 0; i < code.length; i++) {
      await card.getByLabel(`Carácter ${i + 1} de 6`).fill(code[i]);
    }

    const firstTap = card.waitForResponse((r) => r.url().endsWith("/api/rewards/tap"));
    await card.getByRole("button", { name: "Activar mi tarjeta" }).click();
    const tap = await firstTap;
    expect(await tap.json()).toMatchObject({ granted: true });
    // El pase se renueva en cada apertura.
    expect((await tap.allHeaders())["set-cookie"] ?? "").toContain("tangible_pass=");
    await expect(card.getByLabel("1 de 5 sellos")).toBeVisible();

    // Abrirla otra vez (otro toque al sticker) no da un segundo sello.
    const secondTap = card.waitForResponse((r) => r.url().endsWith("/api/rewards/tap"));
    await card.reload();
    expect(await (await secondTap).json()).toMatchObject({ granted: false, stamps: 1 });
    await expect(card.getByLabel("1 de 5 sellos")).toBeVisible();
    expect(cardErrors).toEqual([]);
    await phone.close();

    // ── Tania ve el sello ya puesto en esa cita
    await page.goto("/admin/calendar");
    await page.getByTestId("agenda-appt").filter({ hasText: clientName }).getByTestId("payment-pill").click();
    await expect(page.getByRole("button", { name: "Quitar el sello de esta cita" })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    // Cancelada no ocupa horario ni deja sello para las pruebas que siguen.
    await page.request.patch(`/api/appointments/${appointmentId}`, { data: { status: "CANCELLED" } });
  }
});
