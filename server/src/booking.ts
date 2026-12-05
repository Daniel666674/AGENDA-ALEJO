import { randomInt } from "node:crypto";
import { z } from "zod";
import { type DB, getSettings } from "./db.js";
import { busyWindow, computeSlots, type Busy } from "./availability.js";
import { formatLocal, nowLocalMin, parseLocal, todayLocal, weekdayOf } from "./time.js";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const LOCATIONS = ["estudio", "domicilio", "locacion"] as const;
export type Location = (typeof LOCATIONS)[number];

export const selectionSchema = z.object({
  packageId: z.number().int().positive().optional(),
  serviceIds: z.array(z.number().int().positive()).default([]),
  extraIds: z.array(z.number().int().positive()).default([]),
  locationType: z.enum(LOCATIONS).default("estudio"),
});
export type Selection = z.infer<typeof selectionSchema>;

interface Item { kind: "paquete" | "servicio" | "extra"; ref_id: number; name: string; price_cop: number; duration_min: number }
export interface Quote { items: Item[]; totalCop: number; durationMin: number; travelMin: number }

/** Calcula precio, duración y traslado de una selección del catálogo. */
export async function quote(db: DB, sel: Selection, onlyActive: boolean): Promise<Quote> {
  const items: Item[] = [];
  const act = onlyActive ? " AND active = 1" : "";
  let total = 0;
  let duration = 0;
  if (sel.packageId) {
    const p = await db.get(`SELECT * FROM packages WHERE id = ?${act}`, [sel.packageId]);
    if (!p) throw new HttpError(400, "El paquete no existe o no está disponible");
    const rows = await db.all<{ duration_min: number; qty: number }>(
      "SELECT s.duration_min, ps.qty FROM package_services ps JOIN services s ON s.id = ps.service_id WHERE ps.package_id = ?", [sel.packageId]);
    const dur = rows.reduce((a, r) => a + r.duration_min * r.qty, 0);
    items.push({ kind: "paquete", ref_id: p.id, name: p.name, price_cop: p.price_cop, duration_min: dur });
    total += p.price_cop; duration += dur;
  }
  for (const id of new Set(sel.serviceIds)) {
    const s = await db.get(`SELECT * FROM services WHERE id = ?${act}`, [id]);
    if (!s) throw new HttpError(400, "Un servicio no existe o no está disponible");
    items.push({ kind: "servicio", ref_id: s.id, name: s.name, price_cop: s.price_cop, duration_min: s.duration_min });
    total += s.price_cop; duration += s.duration_min;
  }
  for (const id of new Set(sel.extraIds)) {
    const e = await db.get(`SELECT * FROM extras WHERE id = ?${act}`, [id]);
    if (!e) throw new HttpError(400, "Un extra no existe o no está disponible");
    items.push({ kind: "extra", ref_id: e.id, name: e.name, price_cop: e.price_cop, duration_min: e.extra_min });
    total += e.price_cop; duration += e.extra_min;
  }
  if (!items.some((i) => i.kind !== "extra")) throw new HttpError(400, "Elige al menos un servicio o paquete");
  const st = await getSettings(db);
  const travelMin = Number(st[`travel_${sel.locationType}_min`] ?? 0);
  return { items, totalCop: total, durationMin: duration, travelMin };
}

/** Ventanas ocupadas por citas activas y bloqueos en un rango de días. */
async function busyFor(db: DB, date: string, bufferMin: number, excludeId?: number): Promise<Busy[]> {
  const from = `${date} 00:00`;
  const prev = formatLocal(parseLocal(from) - 24 * 60);
  const next = formatLocal(parseLocal(from) + 48 * 60);
  const appts = await db.all<{ id: number; start_at: string; end_at: string; travel_min: number }>(
    "SELECT id, start_at, end_at, travel_min FROM appointments WHERE status != 'cancelada' AND start_at >= ? AND start_at < ?", [prev, next]);
  const blocks = await db.all<{ start_at: string; end_at: string }>("SELECT start_at, end_at FROM blocks WHERE end_at > ? AND start_at < ?", [prev, next]);
  return [
    ...appts.filter((a) => a.id !== excludeId).map((a) => busyWindow(a.start_at, a.end_at, a.travel_min, bufferMin)),
    ...blocks.map((b) => ({ start: parseLocal(b.start_at), end: parseLocal(b.end_at) })),
  ];
}

export async function availableSlots(db: DB, date: string, q: Quote, opts: { public: boolean; excludeId?: number }): Promise<string[]> {
  const st = await getSettings(db);
  const wh = (await db.get<{ enabled: number; open: string; close: string }>("SELECT * FROM working_hours WHERE weekday = ?", [weekdayOf(date)]))!;
  if (!wh.enabled) return [];
  if (opts.public) {
    const maxDays = Number(st.max_days_ahead);
    if (date > formatLocal(nowLocalMin() + maxDays * 1440).slice(0, 10)) return [];
    if (date < todayLocal()) return [];
  }
  return computeSlots({
    date, open: wh.open, close: wh.close,
    durationMin: q.durationMin, travelMin: q.travelMin,
    stepMin: Number(st.step_min), busy: await busyFor(db, date, Number(st.buffer_min), opts.excludeId),
    earliestMin: opts.public ? nowLocalMin() + Number(st.min_notice_hours) * 60 : undefined,
  });
}

/** ¿Choca el rango [start, end] (con traslado) con otra cita o bloqueo? */
export async function hasConflict(db: DB, startAt: string, durationMin: number, travelMin: number, excludeId?: number): Promise<boolean> {
  const st = await getSettings(db);
  const date = startAt.slice(0, 10);
  const s = parseLocal(startAt);
  const busy = await busyFor(db, date, Number(st.buffer_min), excludeId);
  return busy.some((b) => s - travelMin < b.end && b.start < s + durationMin + travelMin);
}

const digits = (s: string) => s.replace(/\D/g, "");
export function normalizePhone(raw: string): string {
  let d = digits(raw);
  if (d.length === 10 && d.startsWith("3")) d = "57" + d; // celular colombiano sin indicativo
  if (d.length < 10) throw new HttpError(400, "El teléfono no es válido");
  return d;
}

async function newCode(db: DB): Promise<string> {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (;;) {
    let c = "";
    for (let i = 0; i < 6; i++) c += abc[randomInt(abc.length)];
    if (!(await db.get("SELECT 1 FROM appointments WHERE code = ?", [c]))) return c;
  }
}

export const bookingSchema = selectionSchema.extend({
  clientName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(20),
  email: z.string().trim().max(160).default(""),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  address: z.string().trim().max(300).default(""),
  notes: z.string().trim().max(1000).default(""),
  depositCop: z.number().int().min(0).default(0),
  status: z.enum(["pendiente", "confirmada", "realizada", "cancelada"]).optional(),
  force: z.boolean().default(false),
});
export type BookingInput = z.infer<typeof bookingSchema>;

export async function createAppointment(db: DB, input: BookingInput, source: "admin" | "publica") {
  const isPublic = source === "publica";
  const q = await quote(db, input, isPublic);
  const startAt = `${input.date} ${input.time}`;
  if (input.locationType !== "estudio" && !input.address && isPublic)
    throw new HttpError(400, "Indica la dirección o el lugar de la boda");
  const phone = normalizePhone(input.phone);

  const id = await db.tx(async (t) => {
    await t.get("SELECT pg_advisory_xact_lock(4200)"); // serializa reservas: evita doble agendamiento
    if (isPublic) {
      if (!(await availableSlots(t, input.date, q, { public: true })).includes(input.time))
        throw new HttpError(409, "Ese horario ya no está disponible. Elige otro, por favor.");
    } else if (!input.force && (await hasConflict(t, startAt, q.durationMin, q.travelMin))) {
      throw new HttpError(409, "Ese horario se cruza con otra cita o bloqueo.");
    }
    const existing = await t.get<{ id: number }>("SELECT id FROM clients WHERE phone = ?", [phone]);
    let clientId: number;
    if (existing) {
      clientId = existing.id;
      await t.run("UPDATE clients SET name = ?, email = CASE WHEN ? != '' THEN ? ELSE email END WHERE id = ?", [input.clientName, input.email, input.email, clientId]);
    } else {
      clientId = await t.insert("INSERT INTO clients (name, phone, email) VALUES (?,?,?)", [input.clientName, phone, input.email]);
    }
    const endAt = formatLocal(parseLocal(startAt) + q.durationMin);
    const code = await newCode(t);
    const status = isPublic ? "pendiente" : (input.status ?? "confirmada");
    const apptId = await t.insert(
      `INSERT INTO appointments (code, client_id, start_at, end_at, travel_min, status, location_type, address, total_cop, deposit_cop, notes, source)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [code, clientId, startAt, endAt, q.travelMin, status, input.locationType, input.address, q.totalCop, isPublic ? 0 : input.depositCop, input.notes, source]);
    for (const i of q.items)
      await t.run("INSERT INTO appointment_items (appointment_id, kind, ref_id, name, price_cop, duration_min) VALUES (?,?,?,?,?,?)", [apptId, i.kind, i.ref_id, i.name, i.price_cop, i.duration_min]);
    return apptId;
  });
  return getAppointment(db, id);
}

const APPT_SQL = `SELECT a.id, a.code, a.client_id, a.start_at, a.end_at, a.travel_min, a.status, a.location_type, a.address, a.total_cop, a.deposit_cop, a.notes, a.source, c.name AS client_name, c.phone AS client_phone, c.email AS client_email
  FROM appointments a JOIN clients c ON c.id = a.client_id`;

async function withItems(db: DB, rows: any[]) {
  const out = [];
  for (const r of rows) {
    const items = await db.all("SELECT kind, ref_id, name, price_cop, duration_min FROM appointment_items WHERE appointment_id = ? ORDER BY id", [r.id]);
    out.push({ ...r, created_at: undefined, items });
  }
  return out;
}

export async function getAppointment(db: DB, id: number) {
  const r = await db.get(`${APPT_SQL} WHERE a.id = ?`, [id]);
  if (!r) throw new HttpError(404, "Cita no encontrada");
  return (await withItems(db, [r]))[0];
}
export async function getAppointmentByCode(db: DB, code: string) {
  const r = await db.get(`${APPT_SQL} WHERE a.code = ?`, [code.toUpperCase()]);
  if (!r) throw new HttpError(404, "Cita no encontrada");
  return (await withItems(db, [r]))[0];
}
export async function listAppointments(db: DB, from: string, to: string) {
  return withItems(db, await db.all(`${APPT_SQL} WHERE a.start_at < ? AND a.end_at >= ? ORDER BY a.start_at`, [to, from]));
}

export const patchSchema = z.object({
  status: z.enum(["pendiente", "confirmada", "realizada", "cancelada"]).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  address: z.string().max(300).optional(),
  notes: z.string().max(1000).optional(),
  depositCop: z.number().int().min(0).optional(),
  locationType: z.enum(LOCATIONS).optional(),
  force: z.boolean().default(false),
});

export async function patchAppointment(db: DB, id: number, p: z.infer<typeof patchSchema>) {
  await db.tx(async (t) => {
    await t.get("SELECT pg_advisory_xact_lock(4200)");
    const cur = await getAppointment(t, id);
    const dur = parseLocal(cur.end_at) - parseLocal(cur.start_at);
    let startAt = cur.start_at as string;
    if (p.date || p.time) startAt = `${p.date ?? cur.start_at.slice(0, 10)} ${p.time ?? cur.start_at.slice(11)}`;
    let travel = cur.travel_min as number;
    if (p.locationType && p.locationType !== cur.location_type) {
      travel = Number((await getSettings(t))[`travel_${p.locationType}_min`] ?? 0);
    }
    const status = p.status ?? cur.status;
    if (status !== "cancelada" && !p.force && (startAt !== cur.start_at || travel !== cur.travel_min) &&
        (await hasConflict(t, startAt, dur, travel, id))) throw new HttpError(409, "Ese horario se cruza con otra cita o bloqueo.");
    await t.run("UPDATE appointments SET status=?, start_at=?, end_at=?, travel_min=?, location_type=?, address=?, notes=?, deposit_cop=? WHERE id=?",
      [status, startAt, formatLocal(parseLocal(startAt) + dur), travel, p.locationType ?? cur.location_type,
        p.address ?? cur.address, p.notes ?? cur.notes, p.depositCop ?? cur.deposit_cop, id]);
  });
  return getAppointment(db, id);
}
