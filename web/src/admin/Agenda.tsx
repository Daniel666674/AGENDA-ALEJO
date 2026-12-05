import { useCallback, useEffect, useRef, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import esLocale from "@fullcalendar/core/locales/es";
import { api, type Appointment, type Block, type Catalog, type Location, type Selection, selectionQuery, type Status } from "../api";
import { Modal, QrCode } from "../components/ui";
import { baseUrl, cop, duration, fillTemplate, LOCATION_LABEL, prettyDate, prettyTime, STATUS_LABEL, todayStr, waLink } from "../util";

const COLORS: Record<Status, string> = { pendiente: "#b7791f", confirmada: "#3f8f6b", realizada: "#8a7a80", cancelada: "#c9a0a8" };
type Settings = Record<string, string>;
const local = (s: string) => s.slice(0, 16).replace("T", " ");

export default function Agenda() {
  const cal = useRef<FullCalendar>(null);
  const [settings, setSettings] = useState<Settings>({});
  const [cat, setCat] = useState<Catalog | null>(null);
  const [newAt, setNewAt] = useState<{ date: string; time: string } | null>(null);
  const [open, setOpen] = useState<Appointment | null>(null);
  const [blocking, setBlocking] = useState(false);
  const [openBlock, setOpenBlock] = useState<Block | null>(null);

  useEffect(() => {
    api<{ settings: Settings }>("/api/admin/settings").then((r) => setSettings(r.settings));
    api<Catalog>("/api/admin/catalog").then(setCat);
  }, []);
  const refresh = useCallback(() => cal.current?.getApi().refetchEvents(), []);

  return (
    <div className="stack">
      <div className="row spread">
        <h1 style={{ fontSize: "2.2rem" }}>Agenda</h1>
        <div className="row">
          <button className="btn ghost sm" onClick={() => setBlocking(true)}>Bloquear horario</button>
          <button className="btn sm" onClick={() => setNewAt({ date: todayStr(), time: "09:00" })}>+ Nueva cita</button>
        </div>
      </div>
      <div className="row small">
        {(Object.keys(COLORS) as Status[]).map((s) => <span key={s}><span className="badge" style={{ background: COLORS[s] }}>{STATUS_LABEL[s]}</span></span>)}
        <span><span className="badge" style={{ background: "#6f5a62" }}>Bloqueo</span></span>
      </div>
      <div className="cal-wrap">
        <FullCalendar
          ref={cal}
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          locale={esLocale}
          initialView={window.innerWidth < 700 ? "timeGridDay" : "timeGridWeek"}
          headerToolbar={{ left: "prev,next today", center: "title", right: "dayGridMonth,timeGridWeek,timeGridDay" }}
          height="auto" slotMinTime="05:00:00" slotMaxTime="23:00:00" slotDuration="00:30:00" nowIndicator allDaySlot={false}
          selectable editable eventDurationEditable={false} firstDay={1}
          events={(info, ok, fail) => {
            api<{ appointments: Appointment[]; blocks: Block[] }>(`/api/admin/appointments?from=${local(info.startStr)}&to=${local(info.endStr)}`)
              .then((r) => ok([
                ...r.appointments.map((a) => ({
                  id: `a${a.id}`, title: `${a.client_name} · ${a.items.filter((i) => i.kind !== "extra").map((i) => i.name).join(" + ")}`,
                  start: a.start_at.replace(" ", "T"), end: a.end_at.replace(" ", "T"), color: COLORS[a.status], extendedProps: { appt: a },
                })),
                ...r.blocks.map((b) => ({ id: `b${b.id}`, title: `🚫 ${b.reason}`, start: b.start_at.replace(" ", "T"), end: b.end_at.replace(" ", "T"), color: "#6f5a62", editable: false, extendedProps: { block: b } })),
              ])).catch(fail);
          }}
          dateClick={(i) => setNewAt({ date: i.dateStr.slice(0, 10), time: i.dateStr.length > 10 ? i.dateStr.slice(11, 16) : "09:00" })}
          eventClick={(i) => { const p = i.event.extendedProps; if (p.appt) setOpen(p.appt); else setOpenBlock(p.block); }}
          eventDrop={async (i) => {
            const s = i.event.start!; const pad = (n: number) => String(n).padStart(2, "0");
            try {
              await api(`/api/admin/appointments/${i.event.extendedProps.appt.id}`, { method: "PATCH", body: { date: `${s.getFullYear()}-${pad(s.getMonth() + 1)}-${pad(s.getDate())}`, time: `${pad(s.getHours())}:${pad(s.getMinutes())}` } });
              refresh();
            } catch (e: any) { alert(e.message); i.revert(); }
          }}
        />
      </div>
      {newAt && cat && <NewAppointment cat={cat} init={newAt} onClose={() => setNewAt(null)} onSaved={() => { setNewAt(null); refresh(); }} />}
      {open && <Detail a={open} settings={settings} onClose={() => setOpen(null)} onChanged={() => { setOpen(null); refresh(); }} />}
      {blocking && <BlockModal onClose={() => setBlocking(false)} onSaved={() => { setBlocking(false); refresh(); }} />}
      {openBlock && (
        <Modal title="Bloqueo" onClose={() => setOpenBlock(null)}>
          <p><b>{openBlock.reason}</b><br />{openBlock.start_at} → {openBlock.end_at}</p>
          <button className="btn danger" onClick={async () => { await api(`/api/admin/blocks/${openBlock.id}`, { method: "DELETE" }); setOpenBlock(null); refresh(); }}>Quitar bloqueo</button>
        </Modal>
      )}
    </div>
  );
}

function NewAppointment({ cat, init, onClose, onSaved }: { cat: Catalog; init: { date: string; time: string }; onClose: () => void; onSaved: () => void }) {
  const [sel, setSel] = useState<Selection>({ serviceIds: [], extraIds: [], locationType: "estudio" });
  const [f, setF] = useState({ clientName: "", phone: "", date: init.date, time: init.time, address: "", notes: "", depositCop: 0, status: "confirmada" as Status });
  const [slots, setSlots] = useState<string[]>([]);
  const [info, setInfo] = useState<{ durationMin: number; totalCop: number; travelMin: number } | null>(null);
  const [err, setErr] = useState("");
  const [conflict, setConflict] = useState(false);
  const hasMain = !!sel.packageId || sel.serviceIds.length > 0;
  const key = JSON.stringify(sel) + f.date;
  useEffect(() => {
    setSlots([]); setInfo(null);
    if (!hasMain) return;
    api<{ slots: string[]; durationMin: number; totalCop: number; travelMin: number }>(`/api/admin/availability?${selectionQuery(sel, f.date)}`).then((r) => { setSlots(r.slots); setInfo(r); }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const tog = (k: "serviceIds" | "extraIds", id: number) => setSel((s) => ({ ...s, [k]: s[k].includes(id) ? s[k].filter((x) => x !== id) : [...s[k], id] }));

  async function save(force = false) {
    setErr(""); setConflict(false);
    try { await api("/api/admin/appointments", { method: "POST", body: { ...sel, ...f, force } }); onSaved(); }
    catch (e: any) { setErr(e.message); setConflict(e.status === 409); }
  }
  return (
    <Modal title="Nueva cita" onClose={onClose}>
      <div className="two">
        <div className="field"><label>Nombre</label><input value={f.clientName} onChange={(e) => setF({ ...f, clientName: e.target.value })} /></div>
        <div className="field"><label>WhatsApp / celular</label><input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
      </div>
      <div className="field"><label>Paquete</label>
        <select value={sel.packageId ?? ""} onChange={(e) => setSel({ ...sel, packageId: e.target.value ? Number(e.target.value) : undefined })}>
          <option value="">— Ninguno —</option>{cat.packages.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name} · {cop(p.price_cop)}</option>)}
        </select></div>
      <div className="field"><label>Servicios sueltos</label>
        {cat.services.filter((s) => s.active).map((s) => <label className="check" key={s.id}><input type="checkbox" checked={sel.serviceIds.includes(s.id)} onChange={() => tog("serviceIds", s.id)} />{s.name} · {cop(s.price_cop)} · {duration(s.duration_min)}</label>)}</div>
      <div className="field"><label>Extras</label>
        {cat.extras.filter((s) => s.active).map((s) => <label className="check" key={s.id}><input type="checkbox" checked={sel.extraIds.includes(s.id)} onChange={() => tog("extraIds", s.id)} />{s.name} · {cop(s.price_cop)}</label>)}</div>
      <div className="two">
        <div className="field"><label>Lugar</label>
          <select value={sel.locationType} onChange={(e) => setSel({ ...sel, locationType: e.target.value as Location })}>{(Object.keys(LOCATION_LABEL) as Location[]).map((l) => <option key={l} value={l}>{LOCATION_LABEL[l]}</option>)}</select></div>
        <div className="field"><label>Dirección</label><input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} disabled={sel.locationType === "estudio"} /></div>
      </div>
      <div className="two">
        <div className="field"><label>Fecha</label><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        <div className="field"><label>Hora</label><input type="time" step={900} value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></div>
      </div>
      {info && <p className="small muted">Duración {duration(info.durationMin)}{info.travelMin ? ` + ${info.travelMin} min de traslado` : ""} · Total {cop(info.totalCop)}</p>}
      {hasMain && <div className="field"><label>Horarios libres ese día</label>
        {slots.length ? <div className="slots">{slots.map((s) => <button type="button" key={s} className={`slot ${f.time === s ? "on" : ""}`} onClick={() => setF({ ...f, time: s })}>{prettyTime(s)}</button>)}</div> : <p className="small muted">Sin horarios libres dentro del horario laboral (puedes escribir otra hora).</p>}</div>}
      <div className="two">
        <div className="field"><label>Abono recibido (COP)</label><input type="number" min={0} step={10000} value={f.depositCop} onChange={(e) => setF({ ...f, depositCop: Number(e.target.value) })} /></div>
        <div className="field"><label>Estado</label><select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as Status })}>{(Object.keys(STATUS_LABEL) as Status[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></div>
      </div>
      <div className="field"><label>Notas</label><textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
      {err && <p className="error" role="alert">{err}</p>}
      <div className="row"><button className="btn" disabled={!hasMain || !f.clientName || !f.phone} onClick={() => save()}>Guardar cita</button>
        {conflict && <button className="btn ghost" onClick={() => save(true)}>Agendar de todos modos</button>}</div>
    </Modal>
  );
}

function Detail({ a, settings, onClose, onChanged }: { a: Appointment; settings: Settings; onClose: () => void; onChanged: () => void }) {
  const [date, setDate] = useState(a.start_at.slice(0, 10));
  const [time, setTime] = useState(a.start_at.slice(11));
  const [deposit, setDeposit] = useState(a.deposit_cop);
  const [notes, setNotes] = useState(a.notes);
  const [err, setErr] = useState("");
  const vars = { nombre: a.client_name, servicio: a.items.filter((i) => i.kind !== "extra").map((i) => i.name).join(" + "), fecha: prettyDate(a.start_at.slice(0, 10)), hora: prettyTime(a.start_at.slice(11)), codigo: a.code };
  const patch = async (body: object) => { setErr(""); try { await api(`/api/admin/appointments/${a.id}`, { method: "PATCH", body }); onChanged(); } catch (e: any) { setErr(e.message); } };
  return (
    <Modal title={`Cita ${a.code}`} onClose={onClose}>
      <div className="row spread"><b>{a.client_name}</b><span className={`badge ${a.status}`}>{STATUS_LABEL[a.status]}</span></div>
      <p className="muted small">{a.client_phone}{a.client_email ? ` · ${a.client_email}` : ""}<br />{LOCATION_LABEL[a.location_type]}{a.address ? ` — ${a.address}` : ""}{a.travel_min ? ` · traslado ${a.travel_min} min` : ""}<br />Origen: {a.source === "publica" ? "reserva en línea" : "agenda interna"}</p>
      <ul>{a.items.map((i, k) => <li key={k}>{i.name} · {cop(i.price_cop)}</li>)}</ul>
      <p>Total <b>{cop(a.total_cop)}</b> · Abonado <b>{cop(a.deposit_cop)}</b> · Saldo <b>{cop(a.total_cop - a.deposit_cop)}</b></p>
      <div className="row" style={{ marginBottom: 12 }}>
        <a className="btn wa sm" target="_blank" rel="noreferrer" href={waLink(a.client_phone, fillTemplate(settings.wa_msg_confirmacion ?? "", vars))}>WhatsApp: confirmación</a>
        <a className="btn wa sm" target="_blank" rel="noreferrer" href={waLink(a.client_phone, fillTemplate(settings.wa_msg_recordatorio ?? "", vars))}>WhatsApp: recordatorio</a>
      </div>
      <div className="row" style={{ marginBottom: 12 }}>
        {(Object.keys(STATUS_LABEL) as Status[]).filter((s) => s !== a.status).map((s) => <button key={s} className="btn ghost sm" onClick={() => patch({ status: s })}>Marcar {STATUS_LABEL[s].toLowerCase()}</button>)}
      </div>
      <div className="two">
        <div className="field"><label>Fecha</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div className="field"><label>Hora</label><input type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} /></div>
      </div>
      <div className="field"><label>Abono (COP)</label><input type="number" min={0} step={10000} value={deposit} onChange={(e) => setDeposit(Number(e.target.value))} /></div>
      <div className="field"><label>Notas</label><textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
      {err && <p className="error" role="alert">{err}</p>}
      <div className="row"><button className="btn" onClick={() => patch({ date, time, depositCop: deposit, notes })}>Guardar cambios</button>
        <button className="btn danger sm" onClick={() => confirm("¿Eliminar esta cita definitivamente?") && api(`/api/admin/appointments/${a.id}`, { method: "DELETE" }).then(onChanged)}>Eliminar</button></div>
      <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "16px 0" }} />
      <div className="center"><QrCode text={`${baseUrl({ public_url: settings.public_url })}/cita/${a.code}`} size={170} label={`cita-${a.code}`} /></div>
    </Modal>
  );
}

function BlockModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ startAt: `${todayStr()}T09:00`, endAt: `${todayStr()}T18:00`, reason: "No disponible" });
  const [err, setErr] = useState("");
  return (
    <Modal title="Bloquear horario" onClose={onClose}>
      <div className="two">
        <div className="field"><label>Desde</label><input type="datetime-local" value={f.startAt} onChange={(e) => setF({ ...f, startAt: e.target.value })} /></div>
        <div className="field"><label>Hasta</label><input type="datetime-local" value={f.endAt} onChange={(e) => setF({ ...f, endAt: e.target.value })} /></div>
      </div>
      <div className="field"><label>Motivo</label><input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="Descanso, viaje, festivo…" /></div>
      {err && <p className="error">{err}</p>}
      <button className="btn" onClick={() => api("/api/admin/blocks", { method: "POST", body: f }).then(onSaved).catch((e) => setErr(e.message))}>Guardar bloqueo</button>
    </Modal>
  );
}
