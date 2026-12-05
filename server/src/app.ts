import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z, ZodError } from "zod";
import { type DB, DEFAULT_SETTINGS, getSettings } from "./db.js";
import { makeAuth } from "./auth.js";
import {
  HttpError, availableSlots, bookingSchema, createAppointment, getAppointment, getAppointmentByCode,
  listAppointments, patchAppointment, patchSchema, quote, selectionSchema, normalizePhone,
} from "./booking.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_SETTINGS = [
  "business_name", "tagline", "whatsapp", "public_url", "min_notice_hours", "max_days_ahead",
  "deposit_percent", "wa_msg_reserva", "travel_estudio_min", "travel_domicilio_min", "travel_locacion_min",
];
const bool = (v: unknown) => (v ? 1 : 0);
const dateRe = /^\d{4}-\d{2}-\d{2}$/;

export function buildApp(db: DB, password = process.env.ADMIN_PASSWORD ?? "admin123") {
  const app = Fastify({ logger: false });
  const auth = makeAuth(password);

  app.setErrorHandler((err: any, _req, reply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message });
    if (err instanceof ZodError) return reply.code(400).send({ error: "Datos inválidos: " + err.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ") });
    if (err.code === "SQLITE_CONSTRAINT_FOREIGNKEY") return reply.code(409).send({ error: "No se puede eliminar: está en uso. Desactívalo en su lugar." });
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: err.message });
    console.error(err);
    return reply.code(500).send({ error: "Error interno" });
  });

  // ---------- Rutas públicas ----------
  app.get("/api/public/info", async () => {
    const st = getSettings(db);
    return Object.fromEntries(PUBLIC_SETTINGS.map((k) => [k, st[k]]));
  });

  app.get("/api/public/catalog", async () => catalog(db, true));

  app.get("/api/public/availability", async (req) => {
    const qs = req.query as Record<string, string>;
    if (!dateRe.test(qs.date ?? "")) throw new HttpError(400, "Fecha inválida");
    const q = quote(db, parseSelection(qs), true);
    return { slots: availableSlots(db, qs.date, q, { public: true }), durationMin: q.durationMin, totalCop: q.totalCop, travelMin: q.travelMin };
  });

  app.post("/api/public/bookings", async (req, reply) => {
    const body = bookingSchema.parse(req.body);
    const appt = createAppointment(db, { ...body, force: false, depositCop: 0, status: undefined }, "publica");
    return reply.code(201).send(publicView(appt));
  });

  app.get("/api/public/bookings/:code", async (req) => publicView(getAppointmentByCode(db, (req.params as any).code)));

  // ---------- Autenticación ----------
  app.post("/api/auth/login", async (req, reply) => {
    const { password: p } = z.object({ password: z.string() }).parse(req.body);
    if (!auth.check(p)) return reply.code(401).send({ error: "Contraseña incorrecta" });
    return { token: auth.issue() };
  });

  // ---------- Rutas de administración ----------
  app.register(async (admin) => {
    admin.addHook("onRequest", async (req, reply) => {
      const h = req.headers.authorization ?? "";
      if (!auth.verify(h.startsWith("Bearer ") ? h.slice(7) : undefined)) reply.code(401).send({ error: "Sesión expirada" });
    });

    admin.get("/api/admin/catalog", async () => catalog(db, false));
    admin.get("/api/admin/settings", async () => ({ settings: getSettings(db), workingHours: db.prepare("SELECT * FROM working_hours ORDER BY weekday").all() }));

    admin.put("/api/admin/settings", async (req) => {
      const body = z.object({
        settings: z.record(z.string().max(1000)).optional(),
        workingHours: z.array(z.object({
          weekday: z.number().int().min(0).max(6), enabled: z.boolean(),
          open: z.string().regex(/^\d{2}:\d{2}$/), close: z.string().regex(/^\d{2}:\d{2}$/),
        })).optional(),
      }).parse(req.body);
      db.transaction(() => {
        const up = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
        for (const [k, v] of Object.entries(body.settings ?? {})) {
          if (!(k in DEFAULT_SETTINGS)) continue;
          up.run(k, k === "whatsapp" ? normalizePhone(v) : v);
        }
        const wh = db.prepare("UPDATE working_hours SET enabled=?, open=?, close=? WHERE weekday=?");
        for (const w of body.workingHours ?? []) wh.run(bool(w.enabled), w.open, w.close, w.weekday);
      })();
      return { ok: true };
    });

    // Servicios
    const svcSchema = z.object({
      name: z.string().trim().min(2).max(120), description: z.string().max(600).default(""),
      category: z.string().trim().max(60).default("Maquillaje"),
      durationMin: z.number().int().min(5).max(1440), priceCop: z.number().int().min(0),
      imageUrl: z.string().max(500).default(""), active: z.boolean().default(true),
    });
    admin.post("/api/admin/services", async (req) => {
      const b = svcSchema.parse(req.body);
      const r = db.prepare("INSERT INTO services (name, description, category, duration_min, price_cop, image_url, active) VALUES (?,?,?,?,?,?,?)")
        .run(b.name, b.description, b.category, b.durationMin, b.priceCop, b.imageUrl, bool(b.active));
      return { id: Number(r.lastInsertRowid) };
    });
    admin.put("/api/admin/services/:id", async (req) => {
      const b = svcSchema.parse(req.body);
      db.prepare("UPDATE services SET name=?, description=?, category=?, duration_min=?, price_cop=?, image_url=?, active=? WHERE id=?")
        .run(b.name, b.description, b.category, b.durationMin, b.priceCop, b.imageUrl, bool(b.active), (req.params as any).id);
      return { ok: true };
    });
    admin.delete("/api/admin/services/:id", async (req) => { db.prepare("DELETE FROM services WHERE id=?").run((req.params as any).id); return { ok: true }; });

    // Paquetes
    const pkgSchema = z.object({
      name: z.string().trim().min(2).max(120), description: z.string().max(600).default(""),
      priceCop: z.number().int().min(0), imageUrl: z.string().max(500).default(""), active: z.boolean().default(true),
      services: z.array(z.object({ serviceId: z.number().int().positive(), qty: z.number().int().min(1).max(20) })).min(1),
    });
    const savePkgServices = (id: number, list: { serviceId: number; qty: number }[]) => {
      db.prepare("DELETE FROM package_services WHERE package_id=?").run(id);
      const ins = db.prepare("INSERT INTO package_services (package_id, service_id, qty) VALUES (?,?,?)");
      for (const s of list) ins.run(id, s.serviceId, s.qty);
    };
    admin.post("/api/admin/packages", async (req) => {
      const b = pkgSchema.parse(req.body);
      return db.transaction(() => {
        const id = Number(db.prepare("INSERT INTO packages (name, description, price_cop, image_url, active) VALUES (?,?,?,?,?)").run(b.name, b.description, b.priceCop, b.imageUrl, bool(b.active)).lastInsertRowid);
        savePkgServices(id, b.services);
        return { id };
      })();
    });
    admin.put("/api/admin/packages/:id", async (req) => {
      const b = pkgSchema.parse(req.body); const id = Number((req.params as any).id);
      db.transaction(() => {
        db.prepare("UPDATE packages SET name=?, description=?, price_cop=?, image_url=?, active=? WHERE id=?").run(b.name, b.description, b.priceCop, b.imageUrl, bool(b.active), id);
        savePkgServices(id, b.services);
      })();
      return { ok: true };
    });
    admin.delete("/api/admin/packages/:id", async (req) => { db.prepare("DELETE FROM packages WHERE id=?").run((req.params as any).id); return { ok: true }; });

    // Extras
    const exSchema = z.object({ name: z.string().trim().min(2).max(120), priceCop: z.number().int().min(0), extraMin: z.number().int().min(0).max(600).default(0), active: z.boolean().default(true) });
    admin.post("/api/admin/extras", async (req) => {
      const b = exSchema.parse(req.body);
      return { id: Number(db.prepare("INSERT INTO extras (name, price_cop, extra_min, active) VALUES (?,?,?,?)").run(b.name, b.priceCop, b.extraMin, bool(b.active)).lastInsertRowid) };
    });
    admin.put("/api/admin/extras/:id", async (req) => {
      const b = exSchema.parse(req.body);
      db.prepare("UPDATE extras SET name=?, price_cop=?, extra_min=?, active=? WHERE id=?").run(b.name, b.priceCop, b.extraMin, bool(b.active), (req.params as any).id);
      return { ok: true };
    });
    admin.delete("/api/admin/extras/:id", async (req) => { db.prepare("DELETE FROM extras WHERE id=?").run((req.params as any).id); return { ok: true }; });

    // Citas
    admin.get("/api/admin/appointments", async (req) => {
      const { from, to } = req.query as Record<string, string>;
      if (!from || !to) throw new HttpError(400, "Indica from y to");
      const blocks = db.prepare("SELECT * FROM blocks WHERE end_at >= ? AND start_at < ? ORDER BY start_at").all(from.replace("T", " "), to.replace("T", " "));
      return { appointments: listAppointments(db, from.replace("T", " "), to.replace("T", " ")), blocks };
    });
    admin.get("/api/admin/appointments/:id", async (req) => getAppointment(db, Number((req.params as any).id)));
    admin.post("/api/admin/appointments", async (req, reply) => reply.code(201).send(createAppointment(db, bookingSchema.parse(req.body), "admin")));
    admin.patch("/api/admin/appointments/:id", async (req) => patchAppointment(db, Number((req.params as any).id), patchSchema.parse(req.body)));
    admin.delete("/api/admin/appointments/:id", async (req) => { db.prepare("DELETE FROM appointments WHERE id=?").run((req.params as any).id); return { ok: true }; });
    admin.get("/api/admin/availability", async (req) => {
      const qs = req.query as Record<string, string>;
      if (!dateRe.test(qs.date ?? "")) throw new HttpError(400, "Fecha inválida");
      const q = quote(db, parseSelection(qs), false);
      return { slots: availableSlots(db, qs.date, q, { public: false }), durationMin: q.durationMin, totalCop: q.totalCop, travelMin: q.travelMin };
    });

    // Bloqueos
    admin.post("/api/admin/blocks", async (req) => {
      const b = z.object({ startAt: z.string(), endAt: z.string(), reason: z.string().max(200).default("No disponible") }).parse(req.body);
      const s = b.startAt.replace("T", " "), e = b.endAt.replace("T", " ");
      if (e <= s) throw new HttpError(400, "El fin debe ser posterior al inicio");
      return { id: Number(db.prepare("INSERT INTO blocks (start_at, end_at, reason) VALUES (?,?,?)").run(s, e, b.reason).lastInsertRowid) };
    });
    admin.delete("/api/admin/blocks/:id", async (req) => { db.prepare("DELETE FROM blocks WHERE id=?").run((req.params as any).id); return { ok: true }; });

    // Clientas
    admin.get("/api/admin/clients", async () => db.prepare(
      `SELECT c.*, COUNT(a.id) AS appointments, MAX(a.start_at) AS last_appointment
       FROM clients c LEFT JOIN appointments a ON a.client_id = c.id GROUP BY c.id ORDER BY c.name`).all());
    admin.put("/api/admin/clients/:id", async (req) => {
      const b = z.object({ name: z.string().trim().min(2), email: z.string().default(""), notes: z.string().max(2000).default("") }).parse(req.body);
      db.prepare("UPDATE clients SET name=?, email=?, notes=? WHERE id=?").run(b.name, b.email, b.notes, (req.params as any).id);
      return { ok: true };
    });
  });

  // ---------- Frontend compilado (producción) ----------
  const dist = path.resolve(here, "../../web/dist");
  if (fs.existsSync(dist)) {
    app.register(fastifyStatic, { root: dist });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith("/api/")) return reply.code(404).send({ error: "No encontrado" });
      return reply.sendFile("index.html");
    });
  }
  return app;
}

function parseSelection(qs: Record<string, string>) {
  const list = (s?: string) => (s ? s.split(",").filter(Boolean).map(Number) : []);
  return selectionSchema.parse({
    packageId: qs.packageId ? Number(qs.packageId) : undefined,
    serviceIds: list(qs.serviceIds), extraIds: list(qs.extraIds),
    locationType: qs.locationType || "estudio",
  });
}

function catalog(db: DB, onlyActive: boolean) {
  const w = onlyActive ? " WHERE active = 1" : "";
  const services = db.prepare(`SELECT * FROM services${w} ORDER BY category, name`).all();
  const extras = db.prepare(`SELECT * FROM extras${w} ORDER BY name`).all();
  const link = db.prepare(
    "SELECT ps.package_id, ps.service_id, ps.qty, s.name, s.duration_min FROM package_services ps JOIN services s ON s.id = ps.service_id",
  ).all() as any[];
  const packages = (db.prepare(`SELECT * FROM packages${w} ORDER BY price_cop`).all() as any[]).map((p) => {
    const sv = link.filter((l) => l.package_id === p.id);
    return { ...p, services: sv.map((l) => ({ serviceId: l.service_id, name: l.name, qty: l.qty })), duration_min: sv.reduce((a, l) => a + l.duration_min * l.qty, 0) };
  });
  return { services, packages, extras };
}

/** Lo que ve la clienta con su código: sin datos de contacto de otras personas. */
function publicView(a: any) {
  return {
    code: a.code, status: a.status, start_at: a.start_at, end_at: a.end_at, location_type: a.location_type,
    address: a.address, total_cop: a.total_cop, deposit_cop: a.deposit_cop, client_name: a.client_name, items: a.items,
  };
}
