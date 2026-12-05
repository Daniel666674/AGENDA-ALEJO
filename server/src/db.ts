import pg from "pg";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SCHEMA } from "./schema.js";

/** Acceso mínimo a PostgreSQL (Neon en producción, PGlite en local y pruebas). Los parámetros usan `?`. */
export interface DB {
  all<T = any>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T = any>(sql: string, params?: unknown[]): Promise<T | undefined>;
  run(sql: string, params?: unknown[]): Promise<number>;
  /** INSERT que devuelve el id generado. */
  insert(sql: string, params?: unknown[]): Promise<number>;
  tx<T>(fn: (db: DB) => Promise<T>): Promise<T>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

interface Queryable { query(text: string, params?: unknown[]): Promise<{ rows: any[]; rowCount?: number | null; affectedRows?: number }> }

const toPg = (sql: string) => { let i = 0; return sql.replace(/\?/g, () => `$${++i}`); };

function wrap(q: Queryable, hooks: { tx: DB["tx"]; exec: DB["exec"]; close: DB["close"] }): DB {
  const self: DB = {
    async all(sql, params = []) { return (await q.query(toPg(sql), params)).rows; },
    async get(sql, params = []) { return (await q.query(toPg(sql), params)).rows[0]; },
    async run(sql, params = []) { const r = await q.query(toPg(sql), params); return r.affectedRows ?? r.rowCount ?? 0; },
    async insert(sql, params = []) { return Number((await q.query(toPg(sql) + " RETURNING id", params)).rows[0].id); },
    ...hooks,
  };
  return self;
}

export async function openDb(target?: string): Promise<DB> {
  const url = target === undefined ? (process.env.DATABASE_URL ?? process.env.POSTGRES_URL) : undefined;
  let db: DB;
  if (url) {
    const pool = new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10_000 });
    db = wrap(pool, {
      exec: async (sql) => { await pool.query(sql); },
      close: () => pool.end(),
      tx: async (fn) => {
        const c = await pool.connect();
        try {
          await c.query("BEGIN");
          const r = await fn(wrap(c, { tx: (f) => f(db), exec: async (s) => { await c.query(s); }, close: async () => {} }));
          await c.query("COMMIT");
          return r;
        } catch (e) { await c.query("ROLLBACK").catch(() => {}); throw e; } finally { c.release(); }
      },
    });
  } else {
    // Sin DATABASE_URL: Postgres embebido (PGlite), guardado en disco o en memoria.
    const { PGlite } = await import("@electric-sql/pglite");
    const here = path.dirname(fileURLToPath(import.meta.url));
    const dir = target === ":memory:" ? undefined : (target ?? process.env.PGLITE_DIR ?? path.resolve(here, "../data/pglite"));
    const lite = new PGlite(dir);
    await lite.waitReady;
    const make = (q: Queryable): DB => wrap(q, {
      exec: async (sql) => { await lite.exec(sql); },
      close: () => lite.close(),
      tx: (fn) => lite.transaction((t) => fn(make(t as unknown as Queryable))),
    });
    db = make(lite as unknown as Queryable);
  }
  await db.exec(SCHEMA);
  await ensureDefaults(db);
  return db;
}

export const DEFAULT_SETTINGS: Record<string, string> = {
  business_name: "Atelier Nupcial",
  tagline: "Maquillaje profesional para bodas",
  whatsapp: "573000000000", // número genérico: cámbialo en Ajustes
  public_url: "",           // vacío = usa la dirección desde la que se abre la app
  step_min: "30",
  buffer_min: "15",
  travel_estudio_min: "0",
  travel_domicilio_min: "30",
  travel_locacion_min: "60",
  min_notice_hours: "24",
  max_days_ahead: "540",
  deposit_percent: "30",
  wa_msg_reserva: "Hola, quiero agendar *{servicio}* para el {fecha} a las {hora}. Soy {nombre} (código {codigo}).",
  wa_msg_confirmacion: "Hola {nombre} 💗 tu cita de *{servicio}* queda confirmada para el {fecha} a las {hora}. Código: {codigo}. ¡Te esperamos!",
  wa_msg_recordatorio: "Hola {nombre} 💗 te recordamos tu cita de *{servicio}* el {fecha} a las {hora}. ¿Nos confirmas, por favor?",
};

async function ensureDefaults(db: DB) {
  await db.tx(async (t) => {
    await t.get("SELECT pg_advisory_xact_lock(4201)");
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS))
      await t.run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO NOTHING", [k, v]);
    for (let d = 0; d < 7; d++)
      await t.run("INSERT INTO working_hours (weekday, enabled, open, close) VALUES (?, 1, '06:00', '20:00') ON CONFLICT (weekday) DO NOTHING", [d]);
  });
}

export async function getSettings(db: DB): Promise<Record<string, string>> {
  const rows = await db.all<{ key: string; value: string }>("SELECT key, value FROM settings");
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}
