import { expect, test, type APIRequestContext } from "@playwright/test";
import { E2E_TARGETS } from "./constants";
import { login } from "./helpers";

/** Intento de login directo a la API, como lo haría un programa. Devuelve el error o null si entró. */
async function tryLogin(request: APIRequestContext, csrfToken: string, email: string, password: string, ip: string) {
  const res = await request.post("/api/auth/callback/credentials", {
    headers: { "x-forwarded-for": ip },
    form: { csrfToken, email, password, json: "true" },
  });
  return new URL(((await res.json()) as { url: string }).url).searchParams.get("error");
}

const csrf = async (request: APIRequestContext) =>
  ((await (await request.get("/api/auth/csrf")).json()) as { csrfToken: string }).csrfToken;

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

test("una ráfaga de contraseñas al mismo tiempo no se brinca el límite", async ({ request }, info) => {
  const token = await csrf(request);
  const ip = info.project.name === "celular" ? "203.0.113.20" : "203.0.113.21";
  const results = await Promise.all(
    Array.from({ length: 40 }, (_, i) => tryLogin(request, token, `rafaga-${info.project.name}@e2e.test`, `clave-${i}`, ip))
  );
  expect(results.filter((e) => e === "CredentialsSignin")).toHaveLength(10);
  expect(results.filter((e) => e === "too-many-attempts")).toHaveLength(30);
});

test("un ataque al correo de la dueña no la deja fuera de su celular", async ({ page, browser, request }, info) => {
  const owner = E2E_TARGETS[info.project.name as keyof typeof E2E_TARGETS];
  const net = info.project.name === "celular" ? 51 : 52;

  // Ella ya había entrado antes en su celular y su sesión venció.
  await login(page, owner);
  await page.context().clearCookies({ name: /session-token/ });

  const token = await csrf(request);
  const attack = await Promise.all(
    Array.from({ length: 70 }, (_, i) => tryLogin(request, token, owner.email, `clave-${i}`, `198.${net}.${i % 7}.9`))
  );
  expect(attack.filter((e) => e === "CredentialsSignin")).toHaveLength(50);

  // Un navegador desconocido ya no pasa, ni con la contraseña buena.
  const stranger = await browser.newContext({ baseURL: info.project.use.baseURL });
  const strangerPage = await stranger.newPage();
  await strangerPage.goto("/login");
  await strangerPage.locator('input[name="email"]').fill(owner.email);
  await strangerPage.locator('input[name="password"]').fill(owner.password);
  await strangerPage.locator('button[type="submit"]').click();
  await expect(strangerPage.getByText(/demasiados intentos/i)).toBeVisible();
  await stranger.close();

  await login(page, owner);
});

test("el servidor rechaza reservas que la página no ofrece", async ({ request }, info) => {
  const headers = { "x-forwarded-for": info.project.name === "celular" ? "203.0.113.30" : "203.0.113.31" };
  const services = (await (await request.get("/api/services")).json()) as { id: string }[];
  const book = (date: string) =>
    request.post("/api/bookings", {
      headers,
      data: { clientName: "Reserva Falsa", clientPhone: "6145550199", serviceIds: [services[0].id], date },
    });

  const far = await book("2099-01-05T18:00:00.000Z");
  expect(far.status()).toBe(409);
  expect((await far.json()).error).toMatch(/WhatsApp/);

  const oddMinute = new Date(Date.now() + 7 * 24 * 3600_000);
  oddMinute.setUTCHours(18, 7, 0, 0);
  expect((await book(oddMinute.toISOString())).status()).toBe(409);

  expect(await (await request.get("/api/availability?date=2099-01-05&duration=60")).json()).toEqual([]);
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
