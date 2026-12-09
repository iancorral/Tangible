import { expect, test } from "@playwright/test";
import { login, watchErrors } from "./helpers";

test("una cita sin cobrar abre su registro de pago desde Ingresos", async ({ page }) => {
  const errors = watchErrors(page);
  await login(page);
  await page.goto("/admin/revenue?period=month");
  await expect(page.getByTestId("revenue-collected")).toBeVisible();

  // La cita sin pago es de ayer: el día 1 cae en el mes anterior. La fecha se
  // toma del navegador, que corre en hora de Chihuahua.
  if ((await page.evaluate(() => new Date().getDate())) === 1) {
    await page.getByRole("button", { name: "Mes anterior" }).click();
  }

  await page.getByTestId("revenue-due-entry").filter({ hasText: "Fernanda Ortiz" }).click();
  await expect(page).toHaveURL(/\/admin\/calendar\?date=\d{4}-\d{2}-\d{2}&cobrar=[a-f0-9]{24}/);
  await expect(page.getByText(/registro de pago/i)).toBeVisible();
  expect(errors).toEqual([]);
});

test("ingresos está a un toque y clientas sigue a la mano", async ({ page, isMobile }) => {
  const errors = watchErrors(page);
  await login(page);
  await page.goto("/admin");

  // Celular: pestaña de abajo. Compu: columna lateral.
  await page.getByRole("link", { name: "ingresos", exact: true }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/admin\/revenue/);

  // En el celular clientas vive en la hoja "más".
  if (isMobile) await page.getByRole("button", { name: /más/ }).click();
  await page.getByRole("link", { name: /clientas/ }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/admin\/customers/);
  await expect(page.getByText("Mariana López").first()).toBeVisible();
  expect(errors).toEqual([]);
});
