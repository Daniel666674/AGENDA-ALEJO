import { buildApp } from "./app.js";
import { openDb } from "./db.js";
import { seedDemo } from "./seed.js";

const db = openDb();
if (process.env.SEED_DEMO !== "0" && seedDemo(db)) console.log("Catálogo de ejemplo cargado (puedes editarlo en el panel).");
const password = process.env.ADMIN_PASSWORD ?? "admin123";
if (!process.env.ADMIN_PASSWORD) console.warn("⚠ Usando contraseña por defecto 'admin123'. Define ADMIN_PASSWORD antes de publicar.");

const port = Number(process.env.PORT ?? 3001);
buildApp(db, password).listen({ port, host: "0.0.0.0" }).then(() => console.log(`API lista en http://localhost:${port}`));
