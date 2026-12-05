import { hhmmToMin, parseLocal, formatLocal } from "./time.js";

/** Intervalo ocupado en minutos locales (ya incluye traslados y margen). */
export interface Busy { start: number; end: number }

export interface SlotOptions {
  date: string;            // YYYY-MM-DD
  open: string;            // HH:mm
  close: string;           // HH:mm
  durationMin: number;     // duración total del servicio
  travelMin: number;       // traslado antes y después (según lugar)
  stepMin: number;         // cada cuántos minutos se ofrece un horario
  busy: Busy[];            // intervalos ya ocupados
  earliestMin?: number;    // no ofrecer antes de este instante (aviso mínimo)
}

/** Lista de horas de inicio disponibles ("HH:mm") para un día. */
export function computeSlots(o: SlotOptions): string[] {
  const dayStart = parseLocal(`${o.date} 00:00`);
  const openMin = dayStart + hhmmToMin(o.open);
  const closeMin = dayStart + hhmmToMin(o.close);
  const out: string[] = [];
  for (let s = openMin; s + o.durationMin <= closeMin; s += o.stepMin) {
    if (o.earliestMin !== undefined && s < o.earliestMin) continue;
    const from = s - o.travelMin;
    const to = s + o.durationMin + o.travelMin;
    const clash = o.busy.some((b) => from < b.end && b.start < to);
    if (!clash) out.push(formatLocal(s).slice(11));
  }
  return out;
}

/** Ventana ocupada por una cita: servicio + traslados + margen entre citas. */
export function busyWindow(startAt: string, endAt: string, travelMin: number, bufferMin: number): Busy {
  return {
    start: parseLocal(startAt) - travelMin - bufferMin,
    end: parseLocal(endAt) + travelMin + bufferMin,
  };
}
