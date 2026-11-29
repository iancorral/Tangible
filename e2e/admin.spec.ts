import { expect, test } from "@playwright/test";
import { login, watchErrors } from "./helpers";

// Cada sección del panel abre y muestra los datos de prueba. Es la red mínima
// para el rediseño: si una pantalla deja de mostrar algo, aquí se nota.
const SECTIONS: [path: string, expected: string | RegExp][] = [
  // Cita de mañana: siempre es "próxima", sin importar la hora a la que corra la prueba
  ["/admin", "Regina Márquez"],
  ["/admin/calendar", /noviembre|diciembre|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre/i],
  ["/admin/customers", "Mariana López"],
  ["/admin/notes", "Compras"],
  ["/admin/revenue", /\$\s?\d/],
  ["/admin/rewards", "Mariana López"],
  ["/admin/qr", /descargar qr/i],
  ["/admin/schedule", "Curso de capacitación"],
];

test("el panel pide iniciar sesión", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login/);
});

test("todas las secciones del panel abren con sus datos", async ({ page }) => {
  const errors = watchErrors(page);
  await login(page);
  for (const [path, expected] of SECTIONS) {
    await page.goto(path);
    // Solo texto visible: el menú lateral existe oculto en celular.
    await expect(page.getByText(expected).filter({ visible: true }).first(), `sin datos en ${path}`).toBeVisible({ timeout: 10_000 });
  }
  expect(errors).toEqual([]);
});

test("la ficha de una clienta abre desde la lista", async ({ page }) => {
  const errors = watchErrors(page);
  await login(page);
  await page.goto("/admin/customers");
  await page.getByText("Daniela Ruiz").first().click();
  await expect(page).toHaveURL(/\/admin\/customers\/[a-f0-9]{24}/);
  await expect(page.locator('input[value="Daniela Ruiz"]')).toBeVisible();
  expect(errors).toEqual([]);
});
