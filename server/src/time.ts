// Utilidades de fecha/hora local ("YYYY-MM-DD HH:mm"), sin zonas horarias.

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-03-14 09:30" -> minutos desde epoch (tratando la hora como UTC). */
export function parseLocal(s: string): number {
  const [d, t] = s.replace("T", " ").split(" ");
  const [y, m, da] = d.split("-").map(Number);
  const [h, mi] = t.split(":").map(Number);
  return Date.UTC(y, m - 1, da, h, mi) / 60000;
}

export function formatLocal(min: number): string {
  const d = new Date(min * 60000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function hhmmToMin(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** Día de la semana (0 = domingo) de "YYYY-MM-DD". */
export function weekdayOf(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Fecha/hora actual de Colombia (UTC-5) como minutos locales. */
export function nowLocalMin(): number {
  return Math.floor(Date.now() / 60000) - 5 * 60;
}

export function todayLocal(): string {
  return formatLocal(nowLocalMin()).slice(0, 10);
}
