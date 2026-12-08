import { expect, test } from "@playwright/test";

// Quien prueba contraseñas en serie se topa con un límite. IP y correo propios
// de esta prueba para no bloquear a las demás.
test("después de 10 contraseñas equivocadas el login pide esperar", async ({ page }, info) => {
  const ip = info.project.name === "celular" ? "203.0.113.10" : "203.0.113.11";
  await page.setExtraHTTPHeaders({ "x-forwarded-for": ip });
  await page.goto("/login");

  const email = page.locator('input[name="email"]');
  const password = page.locator('input[name="password"]');
  const submit = page.locator('button[type="submit"]');

  for (let i = 0; i < 10; i++) {
    await email.fill(`nadie-${info.project.name}@e2e.test`);
    await password.fill(`equivocada-${i}`);
    await submit.click();
    await expect(page.getByText("Credenciales incorrectas")).toBeVisible();
    await expect(submit).toBeEnabled();
  }

  await password.fill("una-mas");
  await submit.click();
  await expect(page.getByText(/demasiados intentos/i)).toBeVisible();
});

test("las páginas privadas piden no aparecer en buscadores", async ({ request }) => {
  for (const path of ["/login", "/admin"]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.headers()["x-robots-tag"], path).toContain("noindex");
  }
  const home = await request.get("/");
  expect(home.headers()["x-robots-tag"]).toBeUndefined();
  expect(home.headers()["content-security-policy"]).not.toContain("unsafe-eval");
});

test("la API rechaza escrituras que vienen de otro sitio", async ({ request }) => {
  const res = await request.post("/api/bookings", {
    headers: { origin: "https://evil.example" },
    data: {},
  });
  expect(res.status()).toBe(403);
});
