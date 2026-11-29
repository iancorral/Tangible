import { expect, test } from "@playwright/test";
import { login, watchErrors } from "./helpers";

// La reserva desde el sitio público, de principio a fin, como la haría una clienta.
test("una clienta aparta su cita y llega al mensaje de WhatsApp", async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  // Cada proyecto (celular, escritorio) usa su propia clienta para no chocar.
  const phone = testInfo.project.name === "celular" ? "6145559001" : "6145559002";
  const name = testInfo.project.name === "celular" ? "Lucía Prueba" : "Andrea Prueba";

  await page.goto("/");
  await page.getByTestId("service-category").first().click();
  await page.getByTestId("service-option").first().click();
  await expect(page.getByTestId("service-option").first()).toHaveAttribute("aria-pressed", "true");

  // Primer día con horarios libres (domingos y días llenos no tienen).
  const days = page.getByTestId("booking-day");
  const count = await days.count();
  let picked = false;
  for (let i = 0; i < count && !picked; i++) {
    await days.nth(i).click();
    try {
      await expect(page.getByTestId("booking-time").first()).toBeVisible({ timeout: 4_000 });
      picked = true;
    } catch {
      // sin horarios ese día: probar el siguiente
    }
  }
  expect(picked, "ningún día ofreció horarios").toBe(true);
  await page.getByTestId("booking-time").first().click();

  await page.locator('[data-testid="booking-continue"]:visible').click();
  await page.getByTestId("client-name").fill(name);
  await page.getByTestId("client-phone").fill(phone);
  await page.getByTestId("booking-submit").click();

  const whatsapp = page.getByTestId("booking-whatsapp");
  await expect(whatsapp).toBeVisible({ timeout: 15_000 });
  await expect(whatsapp).toHaveAttribute("href", /wa\.me\/5216145550100/);
  expect(errors).toEqual([]);

  // La cita nueva aparece en la lista de clientas del panel.
  await login(page);
  await page.goto("/admin/customers");
  await expect(page.getByText(name)).toBeVisible();
});
