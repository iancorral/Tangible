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
