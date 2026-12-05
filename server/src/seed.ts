import type { DB } from "./db.js";

/** Catálogo de ejemplo (precios en COP). Solo se carga si no hay servicios. */
export async function seedDemo(db: DB): Promise<boolean> {
  return db.tx(async (t) => {
    await t.get("SELECT pg_advisory_xact_lock(4202)");
    const n = await t.get<{ n: number }>("SELECT COUNT(*)::int AS n FROM services");
    if (n && n.n > 0) return false;
    const svc = (name: string, d: string, cat: string, min: number, price: number) =>
      t.insert("INSERT INTO services (name, description, category, duration_min, price_cop) VALUES (?,?,?,?,?)", [name, d, cat, min, price]);
    const novia = await svc("Maquillaje de novia", "Maquillaje de larga duración, acabado luminoso y resistente a fotos y lágrimas.", "Maquillaje", 150, 450000);
    const prueba = await svc("Prueba de maquillaje", "Sesión previa para definir el look del gran día.", "Maquillaje", 120, 250000);
    const madrina = await svc("Maquillaje madrina / invitada", "Look elegante para madrinas, mamás e invitadas.", "Maquillaje", 75, 180000);
    const peinado = await svc("Peinado de novia", "Recogidos y ondas con fijación para toda la jornada.", "Peinado", 90, 300000);
    await svc("Peinado invitada", "Peinado sencillo y elegante.", "Peinado", 60, 120000);
    const pk = (name: string, d: string, price: number) => t.insert("INSERT INTO packages (name, description, price_cop) VALUES (?,?,?)", [name, d, price]);
    const link = (p: number, s: number, q: number) => t.run("INSERT INTO package_services (package_id, service_id, qty) VALUES (?,?,?)", [p, s, q]);
    const p1 = await pk("Paquete Novia Esencial", "Maquillaje y peinado de novia el día de la boda.", 700000);
    await link(p1, novia, 1); await link(p1, peinado, 1);
    const p2 = await pk("Paquete Novia Completo", "Prueba de maquillaje + maquillaje y peinado de novia.", 920000);
    await link(p2, prueba, 1); await link(p2, novia, 1); await link(p2, peinado, 1);
    const p3 = await pk("Paquete Madrinas x3", "Maquillaje para tres madrinas o invitadas.", 480000);
    await link(p3, madrina, 3);
    const ex = (name: string, price: number, min: number) => t.run("INSERT INTO extras (name, price_cop, extra_min) VALUES (?,?,?)", [name, price, min]);
    await ex("Pestañas postizas", 40000, 10);
    await ex("Retoque en el lugar (2 h)", 150000, 0);
    await ex("Aerografía (airbrush)", 80000, 15);
    return true;
  });
}
