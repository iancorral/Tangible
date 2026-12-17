import { expect, test } from "@playwright/test";
import { login, watchErrors } from "./helpers";

// Antes el calendario pintaba máximo 3 bolitas: un día lleno parecía tener
// espacio. Cada cita debe verse, y las canceladas no cuentan.
test("el calendario muestra todas las citas de un día cargado", async ({ page }) => {
  const errors = watchErrors(page);
  await login(page);

  // Día 15 del mes que entra: sin citas del seed y siempre futuro.
  const { date, label } = await page.evaluate(() => {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth() + 1, 15);
    return {
      date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-15`,
      label: `15 de ${d.toLocaleDateString("es-MX", { month: "long" })}`,
    };
  });

  let confirmed = 5;
  await page.route("**/api/appointments", (route) =>
    route.fulfill({
      json: Array.from({ length: confirmed + 1 }, (_, i) => ({
        id: `dots-${i}`,
        date: `${date}T${String(16 + (i % 8)).padStart(2, "0")}:00:00.000Z`,
        endDate: `${date}T${String(16 + (i % 8)).padStart(2, "0")}:45:00.000Z`,
        clientName: `Clienta ${i}`,
        clientPhone: null,
        status: i === confirmed ? "CANCELLED" : "CONFIRMED",
        paymentStatus: "PENDING",
        services: [],
      })),
    })
  );

  const day = page.getByRole("button", { name: new RegExp(label) });
  for (const [count, dots, more] of [[3, 3, 0], [5, 5, 0], [8, 8, 0], [10, 7, 1]]) {
    confirmed = count;
    await page.goto(`/admin/calendar?date=${date}`);
    await expect(day).toHaveAccessibleName(new RegExp(`, ${count} citas$`));
    await expect(day.locator('[data-dot="appointment"]')).toHaveCount(dots);
    await expect(day.locator('[data-dot="more"]')).toHaveCount(more);
  }
  expect(errors).toEqual([]);
});
