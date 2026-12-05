import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "./db.js";
import { seedDemo } from "./seed.js";
import { buildApp } from "./app.js";
import { computeSlots } from "./availability.js";
import { formatLocal, nowLocalMin } from "./time.js";

test("computeSlots respeta horario, duración y ocupados", () => {
  const slots = computeSlots({ date: "2030-01-01", open: "08:00", close: "12:00", durationMin: 120, travelMin: 0, stepMin: 60, busy: [] });
  assert.deepEqual(slots, ["08:00", "09:00", "10:00"]);
  const busy = [{ start: Date.UTC(2030, 0, 1, 9, 0) / 60000, end: Date.UTC(2030, 0, 1, 10, 0) / 60000 }];
  assert.deepEqual(computeSlots({ date: "2030-01-01", open: "08:00", close: "12:00", durationMin: 60, travelMin: 0, stepMin: 60, busy }), ["08:00", "10:00", "11:00"]);
});

async function setup() {
  const db = await openDb(":memory:");
  await seedDemo(db);
  const app = buildApp(db, "secreto");
  const login = await app.inject({ method: "POST", url: "/api/auth/login", payload: { password: "secreto" } });
  const token = login.json().token as string;
  return { app, db, h: { authorization: `Bearer ${token}` } };
}

function futureDate(days: number) { return formatLocal(nowLocalMin() + days * 1440).slice(0, 10); }

test("reserva pública evita doble agendamiento", async () => {
  const { app } = await setup();
  const date = futureDate(10);
  const av = await app.inject({ url: `/api/public/availability?date=${date}&serviceIds=1` });
  const slots = av.json().slots as string[];
  assert.ok(slots.length > 0);
  const body = { clientName: "Ana Gómez", phone: "3001234567", serviceIds: [1], date, time: slots[0] };
  const r1 = await app.inject({ method: "POST", url: "/api/public/bookings", payload: body });
  assert.equal(r1.statusCode, 201);
  assert.equal(r1.json().status, "pendiente");
  const r2 = await app.inject({ method: "POST", url: "/api/public/bookings", payload: body });
  assert.equal(r2.statusCode, 409);
  const av2 = await app.inject({ url: `/api/public/availability?date=${date}&serviceIds=1` });
  assert.ok(!av2.json().slots.includes(slots[0]));
});

test("paquete suma duración de sus servicios y domicilio añade traslado", async () => {
  const { app } = await setup();
  const r = await app.inject({ url: `/api/public/availability?date=${futureDate(12)}&packageId=2&locationType=domicilio` });
  assert.equal(r.json().durationMin, 120 + 150 + 90);
  assert.equal(r.json().travelMin, 30);
  assert.equal(r.json().totalCop, 920000);
});

test("rutas admin exigen sesión y el admin puede crear/mover/cancelar", async () => {
  const { app, h } = await setup();
  assert.equal((await app.inject({ url: "/api/admin/catalog" })).statusCode, 401);
  const date = futureDate(20);
  const c = await app.inject({ method: "POST", url: "/api/admin/appointments", headers: h, payload: { clientName: "Sofía", phone: "573101112233", packageId: 1, date, time: "07:00", depositCop: 200000 } });
  assert.equal(c.statusCode, 201);
  const id = c.json().id;
  assert.equal(c.json().status, "confirmada");
  const clash = await app.inject({ method: "POST", url: "/api/admin/appointments", headers: h, payload: { clientName: "Otra", phone: "3109998877", serviceIds: [3], date, time: "08:00" } });
  assert.equal(clash.statusCode, 409);
  const mv = await app.inject({ method: "PATCH", url: `/api/admin/appointments/${id}`, headers: h, payload: { time: "09:00" } });
  assert.equal(mv.json().start_at, `${date} 09:00`);
  const cancel = await app.inject({ method: "PATCH", url: `/api/admin/appointments/${id}`, headers: h, payload: { status: "cancelada" } });
  assert.equal(cancel.json().status, "cancelada");
  const again = await app.inject({ method: "POST", url: "/api/admin/appointments", headers: h, payload: { clientName: "Otra", phone: "3109998877", serviceIds: [3], date, time: "09:00" } });
  assert.equal(again.statusCode, 201);
});

test("ajustes: cambiar WhatsApp lo normaliza y se refleja públicamente", async () => {
  const { app, h } = await setup();
  const r = await app.inject({ method: "PUT", url: "/api/admin/settings", headers: h, payload: { settings: { whatsapp: "300 111 2233" } } });
  assert.equal(r.statusCode, 200);
  assert.equal((await app.inject({ url: "/api/public/info" })).json().whatsapp, "573001112233");
});
