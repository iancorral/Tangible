import { expect, test, type Page } from "@playwright/test";
import { login, watchErrors } from "./helpers";

/** Mañana en hora de Chihuahua (el navegador de prueba corre en esa zona). */
function tomorrowKey(page: Page) {
  return page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
}

// El recorrido completo de una cita hecha desde el panel. Celular y escritorio
// comparten la base, así que cada uno usa su propio nombre y su propia hora.
test("una cita nueva se cobra, se cancela y se restaura", async ({ page }, info) => {
  const errors = watchErrors(page);
  const name = `Prueba ${info.project.name}`;
  const time = info.project.name === "celular" ? "19:00" : "21:00";
  await login(page);
  const day = await tomorrowKey(page);

  await page.goto("/admin/calendar?new=1");
  const sheet = page.getByRole("dialog");
  await sheet.getByPlaceholder("María García").fill(name);
  await sheet.getByRole("button", { name: /siguiente/i }).click();
  await sheet.getByText("Laminado de cejas", { exact: true }).click();
  await sheet.getByRole("button", { name: /siguiente/i }).click();
  await sheet.locator('input[type="date"]').fill(day);
  await sheet.getByRole("button", { name: time, exact: true }).click();
  await sheet.getByRole("button", { name: /crear cita/i }).click();
  await expect(sheet.getByText(/cita (creada|registrada)/i)).toBeVisible();

  await page.goto(`/admin/calendar?date=${day}`);
  const card = page.getByTestId("agenda-appt").filter({ hasText: name });
  await expect(card).toBeVisible();

  // Cobro
  await card.getByTestId("payment-pill").click();
  await sheet.getByRole("button", { name: "Pagado", exact: true }).click();
  await sheet.getByRole("button", { name: "Efectivo", exact: true }).click();
  await sheet.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(card.getByTestId("payment-pill")).toContainText(/pagado/i);

  // Cancelar y restaurar (las horas de cada proyecto van separadas: restaurar
  // respeta el margen después de cada cita)
  await card.getByText(name).click();
  await sheet.getByRole("button", { name: /^cancelar cita$/i }).click();
  await sheet.getByRole("button", { name: /sí, cancelar/i }).click();
  const cancelled = page.getByTestId("agenda-cancelled").filter({ hasText: name });
  await expect(cancelled).toBeVisible();
  await cancelled.click();
  await sheet.getByRole("button", { name: /restaurar cita/i }).click();
  await expect(card).toBeVisible();

  expect(errors).toEqual([]);
});
