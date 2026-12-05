// Punto de entrada para Vercel (función serverless). Se empaqueta en /api/index.js con `npm run build:api`.
import type { IncomingMessage, ServerResponse } from "node:http";
import { buildApp } from "./app.js";
import { openDb } from "./db.js";
import { seedDemo } from "./seed.js";

let ready: ReturnType<typeof boot> | undefined;

async function boot() {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw new Error("Falta la variable ADMIN_PASSWORD en Vercel.");
  if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL) throw new Error("Falta DATABASE_URL: conecta la base Neon al proyecto en Vercel.");
  const db = await openDb();
  if (process.env.SEED_DEMO !== "0") await seedDemo(db);
  const app = buildApp(db, password);
  await app.ready();
  return app;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    ready ??= boot();
    const app = await ready;
    app.server.emit("request", req, res);
  } catch (e: any) {
    ready = undefined; // reintenta en la próxima petición
    console.error(e);
    res.statusCode = 503;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ error: e?.message ?? "Servicio no disponible" }));
  }
}
