import { expect, test } from "@playwright/test";
import { login, watchErrors } from "./helpers";

test("una nota nueva aparece en el tablero", async ({ page }, info) => {
  const errors = watchErrors(page);
  const title = `Pedido de limas ${info.project.name}`;
  await login(page);
  await page.goto("/admin/notes");

  await page.getByRole("button", { name: /escribe una nota/i }).click();
  await page.getByPlaceholder("Título").fill(title);
  await page.getByRole("button", { name: "Listo", exact: true }).click();
  await expect(page.getByText(title)).toBeVisible();

  expect(errors).toEqual([]);
});

test("las notas que ya pasaron van al final, aparte", async ({ page }) => {
  await login(page);
  await page.goto("/admin/notes");
  const past = page.getByTestId("notes-past");
  await expect(past.getByText("ya pasaron")).toBeVisible();
  await expect(past.getByText("Tianguis")).toBeVisible();
  // Lo que viene (Fisio) no se mezcla con lo que ya pasó.
  await expect(past.getByText("Fisio")).toHaveCount(0);
});
