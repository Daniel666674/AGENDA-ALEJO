import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type DB = Database.Database;
const here = path.dirname(fileURLToPath(import.meta.url));

export function openDb(file?: string): DB {
  const target = file ?? process.env.DB_PATH ?? path.resolve(here, "../data/agenda.db");
  if (target !== ":memory:") fs.mkdirSync(path.dirname(target), { recursive: true });
  const db = new Database(target);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(fs.readFileSync(path.join(here, "schema.sql"), "utf8"));
  ensureDefaults(db);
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

function ensureDefaults(db: DB) {
  const ins = db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)");
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) ins.run(k, v);
  const wh = db.prepare("INSERT OR IGNORE INTO working_hours (weekday, enabled, open, close) VALUES (?, 1, '06:00', '20:00')");
  for (let d = 0; d < 7; d++) wh.run(d);
}

export function getSettings(db: DB): Record<string, string> {
  const rows = db.prepare("SELECT key, value FROM settings").all() as { key: string; value: string }[];
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}
