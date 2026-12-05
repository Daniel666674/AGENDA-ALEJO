import { buildApp } from "./app.js";
import { openDb } from "./db.js";
import { seedDemo } from "./seed.js";

const db = await openDb();
if (process.env.SEED_DEMO !== "0" && (await seedDemo(db))) console.log("Catálogo de ejemplo cargado (puedes editarlo en el panel).");
const password = process.env.ADMIN_PASSWORD ?? "admin123";
if (!process.env.ADMIN_PASSWORD) console.warn("⚠ Usando contraseña por defecto 'admin123'. Define ADMIN_PASSWORD antes de publicar.");

const port = Number(process.env.PORT ?? 3001);
await buildApp(db, password).listen({ port, host: "0.0.0.0" });
console.log(`API lista en http://localhost:${port} (${process.env.DATABASE_URL || process.env.POSTGRES_URL ? "Postgres remoto" : "Postgres local PGlite"})`);
