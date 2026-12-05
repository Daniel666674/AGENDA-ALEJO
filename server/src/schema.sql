-- Esquema SQL de la agenda nupcial (SQLite; portable a PostgreSQL).
-- Fechas/horas se guardan como texto local 'YYYY-MM-DD HH:mm' (Colombia no tiene horario de verano).

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS working_hours (
  weekday INTEGER PRIMARY KEY CHECK (weekday BETWEEN 0 AND 6), -- 0 = domingo
  enabled INTEGER NOT NULL DEFAULT 1,
  open    TEXT NOT NULL DEFAULT '06:00',
  close   TEXT NOT NULL DEFAULT '20:00'
);

CREATE TABLE IF NOT EXISTS services (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  category     TEXT NOT NULL DEFAULT 'Maquillaje',
  duration_min INTEGER NOT NULL CHECK (duration_min > 0),
  price_cop    INTEGER NOT NULL CHECK (price_cop >= 0),
  image_url    TEXT NOT NULL DEFAULT '',
  active       INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS packages (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_cop   INTEGER NOT NULL CHECK (price_cop >= 0),
  image_url   TEXT NOT NULL DEFAULT '',
  active      INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS package_services (
  package_id INTEGER NOT NULL REFERENCES packages(id) ON DELETE CASCADE,
  service_id INTEGER NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  qty        INTEGER NOT NULL DEFAULT 1 CHECK (qty > 0),
  PRIMARY KEY (package_id, service_id)
);

CREATE TABLE IF NOT EXISTS extras (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  name      TEXT NOT NULL,
  price_cop INTEGER NOT NULL CHECK (price_cop >= 0),
  extra_min INTEGER NOT NULL DEFAULT 0 CHECK (extra_min >= 0),
  active    INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS clients (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  phone      TEXT NOT NULL UNIQUE,   -- solo dígitos, con indicativo (57...)
  email      TEXT NOT NULL DEFAULT '',
  notes      TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS appointments (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  code          TEXT NOT NULL UNIQUE,
  client_id     INTEGER NOT NULL REFERENCES clients(id),
  start_at      TEXT NOT NULL,
  end_at        TEXT NOT NULL,
  travel_min    INTEGER NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'pendiente'
                CHECK (status IN ('pendiente','confirmada','realizada','cancelada')),
  location_type TEXT NOT NULL DEFAULT 'estudio'
                CHECK (location_type IN ('estudio','domicilio','locacion')),
  address       TEXT NOT NULL DEFAULT '',
  total_cop     INTEGER NOT NULL DEFAULT 0,
  deposit_cop   INTEGER NOT NULL DEFAULT 0,
  notes         TEXT NOT NULL DEFAULT '',
  source        TEXT NOT NULL DEFAULT 'admin' CHECK (source IN ('admin','publica')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_appt_start ON appointments(start_at);

CREATE TABLE IF NOT EXISTS appointment_items (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  appointment_id INTEGER NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('paquete','servicio','extra')),
  ref_id         INTEGER,
  name           TEXT NOT NULL,
  price_cop      INTEGER NOT NULL,
  duration_min   INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS blocks (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  start_at TEXT NOT NULL,
  end_at   TEXT NOT NULL,
  reason   TEXT NOT NULL DEFAULT 'No disponible'
);
