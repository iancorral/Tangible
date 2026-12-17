import { expect, test, type Page } from "@playwright/test";
import { login, watchErrors } from "./helpers";

type Client = { name: string; phone: string };

/** Elige servicio, el primer horario libre y manda sus datos. Devuelve el día y la hora elegidos. */
async function book(page: Page, client: Client, { remembered = false } = {}): Promise<{ day: number; time: string }> {
  await page.goto("/");
  await page.getByTestId("service-category").first().click();
  await page.getByTestId("service-option").first().click();
  await expect(page.getByTestId("service-option").first()).toHaveAttribute("aria-pressed", "true");

  // Primer día con horarios libres (domingos y días llenos no tienen).
  const days = page.getByTestId("booking-day");
  const count = await days.count();
  let day = -1;
  for (let i = 0; i < count && day < 0; i++) {
    await days.nth(i).click();
    try {
      await expect(page.getByTestId("booking-time").first()).toBeVisible({ timeout: 4_000 });
      day = i;
    } catch {
      // sin horarios ese día: probar el siguiente
    }
  }
  expect(day, "ningún día ofreció horarios").toBeGreaterThanOrEqual(0);
  const slot = page.getByTestId("booking-time").first();
  const time = (await slot.innerText()).trim();
  await slot.click();

  await page.locator('[data-testid="booking-continue"]:visible').click();
  // A quien ya reservó en ese navegador la página la saluda y no pide sus datos.
  // El saludo tarda un instante: hay que esperarlo, no ver si los campos están.
  if (remembered) {
    await expect(page.getByText(`Hola de nuevo, ${client.name.split(" ")[0]}`)).toBeVisible();
  } else {
    await page.getByTestId("client-name").fill(client.name);
    await page.getByTestId("client-phone").fill(client.phone);
  }
  await page.getByTestId("booking-submit").click();
  return { day, time };
}

const card = (page: Page, name: string) => page.getByTestId("booking-request").filter({ hasText: name });

// Cada proyecto (celular, escritorio) usa sus propias clientas e IP para no chocar.
test.beforeEach(async ({ page }, info) => {
  const net = info.project.name === "celular" ? 1 : 2;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `203.0.${net}.${info.line % 250}` });
});

test("la clienta pide su cita y la dueña la confirma", async ({ page }, info) => {
  const errors = watchErrors(page);
  const client =
    info.project.name === "celular"
      ? { name: "Lucía Prueba", phone: "6145550151" }
      : { name: "Andrea Prueba", phone: "6145550152" };

  await book(page, client);
  const whatsapp = page.getByTestId("booking-whatsapp");
  await expect(whatsapp).toBeVisible({ timeout: 15_000 });
  await expect(whatsapp).toHaveAttribute("href", /wa\.me\/5216145550100/);
  expect(decodeURIComponent((await whatsapp.getAttribute("href")) ?? "")).toContain(client.name);

  // Mientras nadie la confirme no es clienta: solo aparece como solicitud.
  await login(page);
  await page.goto("/admin/customers");
  await expect(page.getByText("Mariana López")).toBeVisible();
  await expect(page.getByText(client.name)).toHaveCount(0);

  await page.goto("/admin");
  const request = card(page, client.name);
  await expect(request).toContainText("nueva");
  await expect(request).toContainText("apartado hasta");
  await request.getByTestId("request-confirm").click();

  const notify = request.getByTestId("request-notify");
  await expect(notify).toHaveAttribute("href", new RegExp(`wa\\.me/52${client.phone}`));
  await request.getByRole("button", { name: "cerrar" }).click();
  await expect(request).toHaveCount(0);

  await page.goto("/admin/customers");
  await expect(page.getByText(client.name)).toBeVisible();
  expect(errors).toEqual([]);
});

test("el horario pedido deja de ofrecerse y se libera al rechazarlo", async ({ page }, info) => {
  const client =
    info.project.name === "celular"
      ? { name: "Renata Prueba", phone: "6145550153" }
      : { name: "Camila Prueba", phone: "6145550154" };

  const { day, time } = await book(page, client);
  await expect(page.getByTestId("booking-whatsapp")).toBeVisible({ timeout: 15_000 });

  /** Horarios que la página ofrece ese mismo día; ninguno si ya se llenó. */
  const offered = async () => {
    await page.goto("/");
    await page.getByTestId("service-category").first().click();
    await page.getByTestId("service-option").first().click();
    await page.getByTestId("booking-day").nth(day).click();
    await expect(page.getByTestId("booking-time").or(page.getByText("Agenda llena este día")).first()).toBeVisible();
    return (await page.getByTestId("booking-time").allInnerTexts()).map((t) => t.trim());
  };
  expect(await offered()).not.toContain(time);

  await login(page);
  await page.goto("/admin");
  const request = card(page, client.name);
  await request.getByRole("button", { name: "rechazar" }).click();
  await request.getByRole("button", { name: "sí, rechazar" }).click();
  await expect(request).toContainText("El horario quedó libre");
  await request.getByRole("button", { name: "cerrar" }).click();

  expect(await offered()).toContain(time);
});

test("un teléfono no puede tener dos solicitudes sin contestar", async ({ page }, info) => {
  const client =
    info.project.name === "celular"
      ? { name: "Natalia Prueba", phone: "6145550155" }
      : { name: "Julieta Prueba", phone: "6145550156" };

  await book(page, client);
  await expect(page.getByTestId("booking-whatsapp")).toBeVisible({ timeout: 15_000 });

  const dialog = page.waitForEvent("dialog");
  const second = book(page, client, { remembered: true });
  const message = await dialog;
  expect(message.message()).toMatch(/solicitud tuya por confirmar/);
  await message.accept();
  await second;
  await expect(page.getByTestId("booking-whatsapp")).toHaveCount(0);

  // En la agenda se ve en su día con bolita hueca, y la API no la contesta sin sesión.
  const anonymous = await page.request.get("/api/admin/booking-requests");
  expect(anonymous.status()).toBe(401);

  await login(page);
  const requests = (await (await page.request.get("/api/admin/booking-requests")).json()) as { id: string; clientName: string; date: string }[];
  const mine = requests.find((r) => r.clientName === client.name);
  expect(mine).toBeDefined();
  await page.goto(`/admin/calendar?date=${mine!.date.slice(0, 10)}`);
  await expect(card(page, client.name)).toBeVisible();
  await expect(page.locator('[data-dot="request"]').first()).toBeVisible();
});
