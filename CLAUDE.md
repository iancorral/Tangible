# Tangible · citas y panel de estudios de uñas

## Cliente y problema

Tangible Nails & Art Studio (Chihuahua). Las clientas piden cita desde el sitio público (`studiotangible.com.mx`, llega desde Instagram) eligiendo servicio y horario libre; la solicitud se confirma por WhatsApp. La dueña lleva agenda, cobros, clientas, notas, horario y tarjeta de sellos desde un panel instalable (PWA) en su iPhone.

Desde octubre 2026 el panel es **multi-estudio**: también lo usa iLoveMe (otro estudio), con datos aislados por `studioId`. El sitio público sigue siendo solo de Tangible.

## Stack y decisiones

- **Next.js 16 (App Router) + React 19 + TypeScript estricto**, desplegado en **Vercel**.
- **MongoDB Atlas con Prisma 5** (`prisma/schema.prisma`). Sin migraciones SQL: los índices se aplican con `npx prisma db push`; los cambios de datos van en scripts de `scripts/` con simulacro por defecto y `--apply`.
- **NextAuth 4** con JWT y bcrypt. Cada cuenta pertenece a un estudio; el estudio sale siempre de la sesión (`src/lib/tenant.ts`), nunca del navegador. `src/lib/tenant-guard.test.ts` falla si una consulta no filtra por estudio.
- **Subdominio del panel** (`admin.<dominio>`) resuelto en `src/proxy.ts` (el antiguo `middleware.ts`). Detalle y orden de despliegue en [docs/studios-y-subdominio.md](docs/studios-y-subdominio.md).
- **Tarjeta de sellos:** activación por QR, código de respaldo o enlace por WhatsApp; el celular de la clienta guarda un pase firmado con `REWARDS_PASS_SECRET` (180 días, se renueva cada vez que abre la tarjeta). El sticker NFC solo tiene grabada la URL `/rewards`, sin datos; da el sello el día de su cita, desde 1 h antes, solo en citas agendadas desde el panel; las reservadas en el sitio reciben su sello al registrar el pago (si no, la clienta podía reservar y tocar desde su casa).
- **Citas en línea por confirmar:** lo que se pide en el sitio se guarda en `BookingRequest`, aparte de las citas, y aparta el horario 24 h. Al confirmarla la dueña (inicio o agenda) se crea la cita y la clienta; si no contesta, el horario se libera solo (se calcula con `expiresAt`, sin cron) y la solicitud se queda como vencida hasta que pase su fecha. Una sola solicitud sin contestar por teléfono. El anticipo de $150 se sigue mencionando en el sitio (Tania lo pide cuando quiere, por WhatsApp), pero no es requisito para confirmar. Reglas en `src/lib/booking-requests.server.ts`.
- **WhatsApp por enlace `wa.me`**, sin API de pago. Plantillas en `src/lib/whatsapp.ts`.
- **Zona horaria** de Chihuahua (UTC-6) en `src/lib/timezone.ts`; no usar la del servidor.
- **PWA solo para el panel** (ver `SETUP-PWA.md`): el sitio público no se instala.
- **Tailwind 3**, tonos miel (se quitó el amarillo fuerte). Modo privacidad para ocultar montos en el panel.
- **Vitest** con Prisma simulado (no toca la base). CI en `.github/workflows/ci.yml`: typecheck, lint y pruebas.
- Versiones exactas en `package.json`.
- **Datos de prueba inventados:** en pruebas, comentarios y documentos, nombres ficticios y teléfonos `614 555 01xx`; nunca los de una clienta. Tampoco escribir aquí cómo aprovechar una falla sin arreglar.
- **Seguridad:** límites de intentos guardados en MongoDB (`src/lib/rate-limit.ts`, colección `ClaimAttempt`, llaves con hash): login (fallidos cada 15 min: 10 por IP y 50 por correo; un navegador que ya entró con esa cuenta lleva una cookie firmada y cuenta aparte, para que nadie bloquee a la dueña), reservas públicas (5 por hora por IP, 3 al día por teléfono), cambio de contraseña y canje de tarjeta. El intento se aparta antes de la operación (`allowAttempt`) y se regresa si salió bien (`releaseAttempt`); suma con un comando atómico de MongoDB porque el `upsert` de Prisma no lo es. La reserva en línea acepta solo lo que ofrece la página: hasta 60 días, en la cuadrícula de 30 min y con 30 min de anticipación (`src/lib/availability.ts`). `src/proxy.ts` rechaza escrituras a `/api` que vengan de otro dominio. CSP sin `unsafe-eval` en producción, `noindex` en panel, login y tarjeta.
- **Hook `pre-push` (Husky):** antes de cada push corre typecheck, lint y pruebas; si el destino es `main` (producción), también el e2e. `--no-verify` solo en emergencias y nunca desde Claude.
- **Dependabot** (`.github/dependabot.yml`): PR semanal con menores y parches agrupados, mayores aparte, con espera de días tras cada versión nueva.

## Cómo trabajar aquí

```bash
npm ci
cp .env.example .env      # llenar valores
npx prisma generate
npm run dev
```

- Antes de entregar: `npm run typecheck`, `npm run lint`, `npm test`, `npm run e2e`, `npm audit`.
- `npm run e2e`: recorrido con clics (Playwright, celular y escritorio) sobre el build servido, contra una MongoDB temporal en memoria con datos de `e2e/seed.ts`; nunca toca la base real. `npm run e2e -- --serve` deja la app de prueba en `http://127.0.0.1:3100` (panel en `/admin`, cuenta en `e2e/constants.ts`); ciérrala con Ctrl+C. `--no-build` reusa el último build. Los botones clave llevan `data-testid` para que las pruebas no dependan del diseño: no quitarlos al rediseñar.
- El servidor del e2e corre en UTC, como Vercel y GitHub: lo que dependa de "hoy" debe calcularse en el navegador o con `src/lib/timezone.ts`; si no, de 6 pm a medianoche falla la hidratación (React #418). Ejemplo: `useHydrated` en la agenda.
- `npm test` pasa por `scripts/vitest.mjs`: en Windows, Vitest 4+ no corre ninguna prueba si la terminal abre en `c:\` (minúscula, como VS Code). No llamar `npx vitest` directo desde ahí.
- Detener `next dev` antes de `prisma generate` o `npm run build`: en Windows el motor de Prisma queda bloqueado (EPERM).
- Si `npm install` truena con `Cannot read properties of null (reading 'edgesOut')` (npm 10), hacer el cambio con `npx npm@11 install ...` y luego `npm install` normal para que el lock quede compatible con npm 10 (el de CI).
- El `.env` local apunta a la base real: probar solo lecturas, o usar una base aparte para flujos que escriben.
- Scripts de datos: `db:backup` (respaldo en `scripts/.backups/`, fuera de git), `studios:migrate`, `users:create`, `notes:convert`, `backfill:customers`. Todos leen `.env`.
- Se trabaja desde la PC y desde la laptop: `git fetch` antes de revisar el estado.

## Pendientes

- Panel rediseñado con la maqueta H (aprobada por Tania el 2026-12-07; sale directo a producción junto con la división de Ingresos en cobrado / por cobrar / por venir). Cómo está hecho: los colores de Tailwind salen de variables (`--c-*` en `globals.css`); el sitio público usa los de `:root` y `body:has(.panel)` los cambia por los de H, así que el sitio y `/rewards` no se tocan. Piezas comunes con prefijo `ui-` en `globals.css` y `src/components/admin/ui/` (`Sheet`, `Switch`). Letra Poppins (`src/app/fonts.ts`), letras de la dueña en `public/studios/tangible/lettering.webp`. Sin emojis ni símbolos tipo emoji en la interfaz.
- Tania está probando el panel H con fondo hueso (desde el 2026-12-07). Si no se adapta, volver al diseño anterior conservando las funciones nuevas (ingresos divididos, notas, etc.); se decide en unos días. Animaciones del panel: clases `ui-page`, `ui-fade`, `ui-press` y `useSheetClose`, todas apagadas con reducir movimiento.
- Sitio público y reserva (maquetas G e I en `design/mockups/`, rama `chore/e2e-baseline`): se publican a fines de diciembre (la maqueta I ya sigue el flujo "por confirmar", con el botón de WhatsApp antes del resumen), cuando Tania lo presente con su video de año nuevo. Junto con eso, el trabajo de SEO local (Search Console, perfil de Google, páginas por servicio, JSON-LD, sitemap, reseñas). Falta elegir si agendar va fijo abajo o en el encabezado del celular.
- Fotos de trabajos: las originales van en `fotos/` (fuera de git) y `node scripts/photos.mjs` las optimiza (WebP 480/960, sin metadatos) y mantiene `trabajos.json` (alt, set, hide editables). En la maqueta G salen al azar en cada visita. Al implementar en Next: destino `public/trabajos/`. Si las fotos crecen mucho o Tania quiere subirlas ella, evaluar subida desde el panel (Vercel Blob o similar).
- Pruebas e2e por ampliar: horario y premios (sellos a mano, canjear). La activación de tarjeta y el sello por sticker ya tienen prueba (`e2e/rewards.spec.ts`).
- CSP: ya sin `'unsafe-eval'` en producción; queda `'unsafe-inline'` en scripts. Quitarlo pide nonce, y eso obliga a que todas las páginas sean dinámicas (el sitio público hoy es estático). Evaluarlo junto con el sitio nuevo de diciembre.
- Revisar fuera del código: 2FA en GitHub, Vercel y MongoDB Atlas; usuario de Atlas solo con `readWrite` a su base; respaldos de Atlas activos; alertas de Dependabot y escaneo de secretos encendidos en el repo.
- `CRON_SECRET` está en `.env` pero ningún código lo usa: confirmar si sobra.
- Confirmar si ya se hicieron los pasos 7 a 11 del subdominio (DNS, `ADMIN_HOST` en Vercel, reinstalar la app).
- Saltos mayores pendientes de evaluar: Prisma 5 → 7 (revisar soporte de MongoDB), Tailwind 3 → 4, ESLint 9 → 10, TypeScript 5 → 7.
- Seguridad, siguiente tanda (del repaso del 2026-12-08):
  - Primero: Turnstile junto con el formulario nuevo (explicárselo antes a Ian; pide cuenta gratis de Cloudflare). La confirmación de la dueña ya está.
  - Al lanzar el sitio: vigilar el límite de 5 reservas por hora por IP; los celulares de una misma compañía pueden compartir IP.
  - Después: topes a montos y a `offset` de ingresos, validar horas de días bloqueados, máximo de 72 bytes en contraseñas, revocar una tarjeta individual, y subir `mongodb-memory-server` (solo pruebas).
- Dominio: `studiotangible.com.mx` redirige a `www` con 307 (temporal); cambiarlo a permanente (308) en Vercel → Domains. No hay `robots.txt` ni `sitemap.xml` (van con el sitio nuevo).
- Número de WhatsApp: evaluar una segunda línea (eSIM) solo para WhatsApp Business y armar el enlace `wa.me` en el servidor.
- Reescribir los efectos marcados con `eslint-disable-next-line react-hooks/set-state-in-effect` cuando se toquen esos componentes.
