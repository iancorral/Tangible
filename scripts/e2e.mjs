// Pruebas de recorrido con clics sobre el build servido, contra una base MongoDB
// temporal en memoria (nunca la real, aunque exista .env).
//
//   npm run e2e            → build, base temporal con datos de prueba y Playwright
//   npm run e2e -- --serve → igual, pero deja la app corriendo en :3100 para verla
//   agrega --no-build para reusar el último build
//
// Las variables se pasan por entorno: tienen prioridad sobre .env, tanto en
// Next como en Prisma, así nada de .env alcanza a la base de pruebas.

import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";

const args = process.argv.slice(2);
const serve = args.includes("--serve");
const build = !args.includes("--no-build");
const passthrough = args.filter((a) => !["--serve", "--no-build"].includes(a));

const PORT = 3100;
const DB_PORT = 27099;

function run(command, commandArgs, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, commandArgs, { stdio: "inherit", env, shell: process.platform === "win32" });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${command} ${commandArgs.join(" ")} salió con ${code}`))));
  });
}

// Prisma exige replica set para escribir en MongoDB.
const replSet = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: "wiredTiger" },
  instanceOpts: [{ port: DB_PORT }],
});
const databaseUrl = replSet.getUri("tangible_e2e");
if (!databaseUrl.startsWith(`mongodb://127.0.0.1:${DB_PORT}/`)) {
  await replSet.stop();
  throw new Error(`URL inesperada para la base de pruebas: ${databaseUrl}`);
}

const env = {
  ...process.env,
  DATABASE_URL: databaseUrl,
  NEXTAUTH_SECRET: randomBytes(32).toString("base64"),
  NEXTAUTH_URL: `http://127.0.0.1:${PORT}`,
  REWARDS_PASS_SECRET: randomBytes(32).toString("base64"),
  NEXT_PUBLIC_APP_URL: `http://127.0.0.1:${PORT}`,
  NEXT_PUBLIC_WHATSAPP_NUMBER: "5216145550100",
  NEXT_PUBLIC_BUSINESS_NAME: "Tangible Nails & Art Studio",
  PUBLIC_STUDIO_SLUG: "tangible",
  ADMIN_HOST: "",
  GOOGLE_REVIEW_URL: "",
  E2E_PORT: String(PORT),
  // Como Vercel y GitHub: el servidor en UTC. Con la hora de México en la PC,
  // los errores de "el servidor cree que ya es mañana" no salían aquí.
  TZ: "UTC",
};

let exitCode = 0;
let server;
// En Windows el proceso es la shell: hay que cerrar el árbol o Next queda vivo
// respondiendo con un build viejo.
function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else child.kill("SIGTERM");
}
const shutdown = async () => {
  killTree(server);
  await replSet.stop();
};
process.on("SIGINT", async () => { await shutdown(); process.exit(130); });

try {
  await run("npx", ["prisma", "db", "push", "--skip-generate"], env);
  await run("node", ["node_modules/ts-node/dist/bin.js", "--project", "tsconfig.scripts.json", "e2e/seed.ts"], env);
  if (build) await run("npx", ["next", "build"], env);
  if (serve) {
    console.log(`\nApp de prueba en http://127.0.0.1:${PORT} (panel en /admin). Ctrl+C para cerrar.\n`);
    server = spawn("npx", ["next", "start", "-p", String(PORT), "-H", "127.0.0.1"], { stdio: "inherit", env, shell: process.platform === "win32" });
    await new Promise((resolve) => server.on("exit", resolve));
  } else {
    await run("npx", ["playwright", "test", ...passthrough], env);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  exitCode = 1;
} finally {
  await shutdown();
}
process.exit(exitCode);
