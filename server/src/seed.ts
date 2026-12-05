import { openDb, type DB } from "./db.js";

/** Catálogo de ejemplo (precios en COP). Solo se carga si no hay servicios. */
export function seedDemo(db: DB) {
  const n = (db.prepare("SELECT COUNT(*) n FROM services").get() as { n: number }).n;
  if (n > 0) return false;
  const svc = db.prepare("INSERT INTO services (name, description, category, duration_min, price_cop) VALUES (?,?,?,?,?)");
  const id = (r: { lastInsertRowid: number | bigint }) => Number(r.lastInsertRowid);
  const novia = id(svc.run("Maquillaje de novia", "Maquillaje de larga duración, acabado luminoso y resistente a fotos y lágrimas.", "Maquillaje", 150, 450000));
  const prueba = id(svc.run("Prueba de maquillaje", "Sesión previa para definir el look del gran día.", "Maquillaje", 120, 250000));
  const madrina = id(svc.run("Maquillaje madrina / invitada", "Look elegante para madrinas, mamás e invitadas.", "Maquillaje", 75, 180000));
  const peinado = id(svc.run("Peinado de novia", "Recogidos y ondas con fijación para toda la jornada.", "Peinado", 90, 300000));
  const peinadoInv = id(svc.run("Peinado invitada", "Peinado sencillo y elegante.", "Peinado", 60, 120000));
  const pk = db.prepare("INSERT INTO packages (name, description, price_cop) VALUES (?,?,?)");
  const link = db.prepare("INSERT INTO package_services (package_id, service_id, qty) VALUES (?,?,?)");
  const p1 = id(pk.run("Paquete Novia Esencial", "Maquillaje y peinado de novia el día de la boda.", 700000));
  link.run(p1, novia, 1); link.run(p1, peinado, 1);
  const p2 = id(pk.run("Paquete Novia Completo", "Prueba de maquillaje + maquillaje y peinado de novia.", 920000));
  link.run(p2, prueba, 1); link.run(p2, novia, 1); link.run(p2, peinado, 1);
  const p3 = id(pk.run("Paquete Madrinas x3", "Maquillaje para tres madrinas o invitadas.", 480000));
  link.run(p3, madrina, 3);
  const ex = db.prepare("INSERT INTO extras (name, price_cop, extra_min) VALUES (?,?,?)");
  ex.run("Pestañas postizas", 40000, 10);
  ex.run("Retoque en el lugar (2 h)", 150000, 0);
  ex.run("Aerografía (airbrush)", 80000, 15);
  void peinadoInv;
  return true;
}

if (process.argv[1]?.endsWith("seed.ts")) {
  const db = openDb();
  console.log(seedDemo(db) ? "Catálogo de ejemplo cargado." : "Ya existen servicios; no se cargó nada.");
}
