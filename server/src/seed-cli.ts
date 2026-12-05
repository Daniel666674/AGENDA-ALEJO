import { openDb } from "./db.js";
import { seedDemo } from "./seed.js";

const db = await openDb();
console.log((await seedDemo(db)) ? "Catálogo de ejemplo cargado." : "Ya existen servicios; no se cargó nada.");
await db.close();
