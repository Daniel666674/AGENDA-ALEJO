import { useEffect, useState } from "react";
import { api } from "../api";

interface WH { weekday: number; enabled: number | boolean; open: string; close: string }
const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

function F({ s, set, k, label, type = "text", help }: { s: Record<string, string>; set: (k: string) => (e: { target: { value: string } }) => void; k: string; label: string; type?: string; help?: string }) {
  return (
    <div className="field"><label htmlFor={k}>{label}</label><input id={k} type={type} value={s[k] ?? ""} onChange={set(k)} />{help && <span className="small muted">{help}</span>}</div>
  );
}

export default function SettingsPage() {
  const [s, setS] = useState<Record<string, string>>({});
  const [wh, setWh] = useState<WH[]>([]);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  useEffect(() => { api<{ settings: Record<string, string>; workingHours: WH[] }>("/api/admin/settings").then((r) => { setS(r.settings); setWh(r.workingHours); }); }, []);
  const set = (k: string) => (e: { target: { value: string } }) => setS({ ...s, [k]: e.target.value });
  async function save() {
    setMsg(""); setErr("");
    try { await api("/api/admin/settings", { method: "PUT", body: { settings: s, workingHours: wh.map((w) => ({ ...w, enabled: !!w.enabled })) } }); setMsg("Cambios guardados ✔"); }
    catch (e: any) { setErr(e.message); }
  }
  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <h1 style={{ fontSize: "2.2rem" }}>Ajustes</h1>
      <div className="card"><h3>Negocio</h3>
        <F s={s} set={set} k="business_name" label="Nombre del negocio" /><F s={s} set={set} k="tagline" label="Frase corta" />
        <F s={s} set={set} k="whatsapp" label="Número de WhatsApp" help="Con o sin indicativo (ej. 300 123 4567). El número actual es genérico: cámbialo por el real." />
        <F s={s} set={set} k="public_url" label="Dirección pública de la app (para los QR)" help="Ej. https://mi-agenda.com. Déjalo vacío para usar la dirección actual." />
        <F s={s} set={set} k="deposit_percent" label="Anticipo sugerido (%)" type="number" />
      </div>
      <div className="card"><h3>Tiempos de agendamiento</h3>
        <div className="two"><F s={s} set={set} k="step_min" label="Intervalo entre horarios (min)" type="number" /><F s={s} set={set} k="buffer_min" label="Margen entre citas (min)" type="number" /></div>
        <div className="two"><F s={s} set={set} k="travel_domicilio_min" label="Traslado a domicilio (min, ida y vuelta c/u)" type="number" /><F s={s} set={set} k="travel_locacion_min" label="Traslado al lugar de la boda (min)" type="number" /></div>
        <div className="two"><F s={s} set={set} k="min_notice_hours" label="Aviso mínimo para reservar (horas)" type="number" /><F s={s} set={set} k="max_days_ahead" label="Máximo de días hacia adelante" type="number" /></div>
      </div>
      <div className="card"><h3>Horario laboral (reservas en línea)</h3>
        <p className="small muted">Desde el panel puedes agendar fuera de este horario (por ejemplo, bodas de madrugada).</p>
        {wh.map((w, i) => (
          <div className="row" key={w.weekday} style={{ marginBottom: 8 }}>
            <label className="check" style={{ width: 130 }}><input type="checkbox" checked={!!w.enabled} onChange={(e) => setWh(wh.map((x, j) => j === i ? { ...x, enabled: e.target.checked } : x))} />{DIAS[w.weekday]}</label>
            <input type="time" style={{ width: 130 }} value={w.open} onChange={(e) => setWh(wh.map((x, j) => j === i ? { ...x, open: e.target.value } : x))} aria-label={`Apertura ${DIAS[w.weekday]}`} />
            <span>a</span>
            <input type="time" style={{ width: 130 }} value={w.close} onChange={(e) => setWh(wh.map((x, j) => j === i ? { ...x, close: e.target.value } : x))} aria-label={`Cierre ${DIAS[w.weekday]}`} />
          </div>
        ))}
      </div>
      <div className="card"><h3>Mensajes de WhatsApp</h3>
        <p className="small muted">Variables: {"{nombre} {servicio} {fecha} {hora} {codigo}"}</p>
        {([["wa_msg_reserva", "Mensaje de la clienta al reservar"], ["wa_msg_confirmacion", "Confirmación"], ["wa_msg_recordatorio", "Recordatorio"]] as const).map(([k, l]) => (
          <div className="field" key={k}><label htmlFor={k}>{l}</label><textarea id={k} value={s[k] ?? ""} onChange={set(k)} /></div>
        ))}
      </div>
      {msg && <p className="notice">{msg}</p>}{err && <p className="error">{err}</p>}
      <button className="btn" onClick={save}>Guardar cambios</button>
    </div>
  );
}
