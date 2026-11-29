import { expect, type Page } from "@playwright/test";
import { E2E_USER } from "./constants";

/** Falla la prueba si la página lanza un error de JavaScript. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

export async function login(page: Page) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(E2E_USER.email);
  await page.locator('input[name="password"]').fill(E2E_USER.password);
  await page.locator('button[type="submit"]').click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 15_000 });
}
