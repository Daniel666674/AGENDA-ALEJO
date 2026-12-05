import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { api, selectionQuery, type Catalog, type Info, type Location, type Selection } from "../api";
import { QrCode, useAsync } from "../components/ui";
import { baseUrl, cop, duration, fillTemplate, LOCATION_LABEL, prettyDate, prettyTime, todayStr, waLink } from "../util";

interface Avail { slots: string[]; durationMin: number; totalCop: number; travelMin: number }
interface Done { code: string; start_at: string; client_name: string; items: { name: string }[] }

export default function Book() {
  const info = useOutletContext<Info | null>();
  const [params] = useSearchParams();
  const { data: cat } = useAsync(() => api<Catalog>("/api/public/catalog"));
  const [step, setStep] = useState(1);
  const [sel, setSel] = useState<Selection>({ serviceIds: [], extraIds: [], locationType: "estudio" });
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [avail, setAvail] = useState<Avail | null>(null);
  const [availErr, setAvailErr] = useState("");
  const [form, setForm] = useState({ clientName: "", phone: "", email: "", address: "", notes: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);

  useEffect(() => {
    const p = Number(params.get("paquete")), s = Number(params.get("servicio"));
    if (p) setSel((x) => ({ ...x, packageId: p }));
    if (s) setSel((x) => ({ ...x, serviceIds: [s] }));
  }, [params]);

  const hasMain = !!sel.packageId || sel.serviceIds.length > 0;
  const selKey = JSON.stringify(sel);
  useEffect(() => {
    setTime(""); setAvail(null); setAvailErr("");
    if (!date || !hasMain) return;
    api<Avail>(`/api/public/availability?${selectionQuery(sel, date)}`).then(setAvail).catch((e) => setAvailErr(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, selKey]);

  const summary = useMemo(() => {
    if (!cat) return { lines: [] as { name: string; price: number }[], total: 0 };
    const lines: { name: string; price: number }[] = [];
    const pk = cat.packages.find((p) => p.id === sel.packageId);
    if (pk) lines.push({ name: pk.name, price: pk.price_cop });
    for (const id of sel.serviceIds) { const s = cat.services.find((x) => x.id === id); if (s) lines.push({ name: s.name, price: s.price_cop }); }
    for (const id of sel.extraIds) { const e = cat.extras.find((x) => x.id === id); if (e) lines.push({ name: e.name, price: e.price_cop }); }
    return { lines, total: lines.reduce((a, l) => a + l.price, 0) };
  }, [cat, sel]);

  const toggle = (key: "serviceIds" | "extraIds", id: number) =>
    setSel((s) => ({ ...s, [key]: s[key].includes(id) ? s[key].filter((x) => x !== id) : [...s[key], id] }));

  async function submit() {
    setErr(""); setBusy(true);
    try {
      const r = await api<Done>("/api/public/bookings", { method: "POST", body: { ...sel, ...form, date, time } });
      setDone(r);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  if (done && info) {
    const msg = fillTemplate(info.wa_msg_reserva, {
      servicio: done.items.filter((i) => i.name).map((i) => i.name).join(" + "), fecha: prettyDate(done.start_at.slice(0, 10)),
      hora: prettyTime(done.start_at.slice(11)), nombre: done.client_name, codigo: done.code,
    });
    const url = `${baseUrl(info)}/cita/${done.code}`;
    return (
      <main className="container" style={{ padding: "40px 0" }}>
        <div className="card center stack" style={{ maxWidth: 560, margin: "0 auto" }}>
          <h1 style={{ fontSize: "2.4rem" }}>¡Solicitud recibida! 💗</h1>
          <p>Tu cita queda <b>pendiente de confirmación</b>. Envíanos el mensaje por WhatsApp para confirmarla y acordar el anticipo.</p>
          <p className="price">{done.code}</p>
          <p className="muted">{prettyDate(done.start_at.slice(0, 10))} · {prettyTime(done.start_at.slice(11))}</p>
          <a className="btn wa" target="_blank" rel="noreferrer" href={waLink(info.whatsapp, msg)}>Confirmar por WhatsApp</a>
          <div style={{ display: "grid", placeItems: "center" }}><QrCode text={url} size={200} label={`cita-${done.code}`} /></div>
          <p className="small muted">Guarda este QR o tu código para consultar tu cita.</p>
          <Link to="/" className="btn ghost">Volver al inicio</Link>
        </div>
      </main>
    );
  }

  const stepOk1 = hasMain;
  const stepOk2 = !!date && !!time && (sel.locationType === "estudio" || form.address.trim().length > 3);
  const stepOk3 = form.clientName.trim().length >= 2 && form.phone.replace(/\D/g, "").length >= 7;
  const maxDate = info ? new Date(Date.now() + Number(info.max_days_ahead) * 864e5).toISOString().slice(0, 10) : undefined;

  return (
    <main className="container" style={{ padding: "32px 0 48px" }}>
      <h1 style={{ fontSize: "2.4rem" }}>Reserva tu cita</h1>
      <div className="steps" aria-label="Progreso">
        {["1. Servicios", "2. Lugar y fecha", "3. Tus datos"].map((t, i) => <span key={t} className={step === i + 1 ? "on" : ""}>{t}</span>)}
      </div>
      <div className="layout-2">
        <div className="stack">
          {step === 1 && cat && (
            <>
              <h3>Paquetes</h3>
              <div className="grid cols">
                {cat.packages.map((p) => (
                  <div key={p.id} className={`card select ${sel.packageId === p.id ? "selected" : ""}`} role="button" tabIndex={0}
                    onClick={() => setSel((s) => ({ ...s, packageId: s.packageId === p.id ? undefined : p.id }))}
                    onKeyDown={(e) => e.key === "Enter" && setSel((s) => ({ ...s, packageId: s.packageId === p.id ? undefined : p.id }))}>
                    <h3>{p.name}</h3><p className="small muted">{p.description}</p>
                    <div className="row spread"><b className="price">{cop(p.price_cop)}</b><span className="small muted">{duration(p.duration_min)}</span></div>
                  </div>
                ))}
              </div>
              <h3>Servicios individuales</h3>
              <div className="grid cols">
                {cat.services.map((s) => (
                  <label key={s.id} className={`card select check ${sel.serviceIds.includes(s.id) ? "selected" : ""}`}>
                    <input type="checkbox" checked={sel.serviceIds.includes(s.id)} onChange={() => toggle("serviceIds", s.id)} />
                    <span><b>{s.name}</b><br /><span className="small muted">{cop(s.price_cop)} · {duration(s.duration_min)}</span></span>
                  </label>
                ))}
              </div>
              {!!cat.extras.length && <>
                <h3>Complementos</h3>
                <div className="grid cols">
                  {cat.extras.map((e) => (
                    <label key={e.id} className={`card select check ${sel.extraIds.includes(e.id) ? "selected" : ""}`}>
                      <input type="checkbox" checked={sel.extraIds.includes(e.id)} onChange={() => toggle("extraIds", e.id)} />
                      <span><b>{e.name}</b><br /><span className="small muted">{cop(e.price_cop)}</span></span>
                    </label>
                  ))}
                </div>
              </>}
              <button className="btn" disabled={!stepOk1} onClick={() => setStep(2)}>Continuar</button>
            </>
          )}

          {step === 2 && (
            <div className="card stack">
              <div className="field">
                <label>¿Dónde será el servicio?</label>
                <div className="stack">
                  {(Object.keys(LOCATION_LABEL) as Location[]).map((l) => (
                    <label key={l} className="check"><input type="radio" name="loc" checked={sel.locationType === l} onChange={() => setSel((s) => ({ ...s, locationType: l }))} />{LOCATION_LABEL[l]}</label>
                  ))}
                </div>
              </div>
              {sel.locationType !== "estudio" && (
                <div className="field"><label htmlFor="addr">Dirección o lugar de la boda</label><input id="addr" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Ciudad, barrio, hotel o finca…" /></div>
              )}
              <div className="field"><label htmlFor="d">Fecha</label><input id="d" type="date" min={todayStr()} max={maxDate} value={date} onChange={(e) => setDate(e.target.value)} /></div>
              {availErr && <p className="error">{availErr}</p>}
              {avail && (avail.slots.length ? (
                <div className="field">
                  <label>Horarios disponibles · duración {duration(avail.durationMin)}{avail.travelMin ? ` (+${avail.travelMin} min de traslado)` : ""}</label>
                  <div className="slots">{avail.slots.map((s) => <button type="button" key={s} className={`slot ${time === s ? "on" : ""}`} onClick={() => setTime(s)}>{prettyTime(s)}</button>)}</div>
                </div>
              ) : <p className="notice">No hay horarios disponibles ese día. Prueba con otra fecha o escríbenos por WhatsApp.</p>)}
              <div className="row"><button className="btn ghost" onClick={() => setStep(1)}>Atrás</button><button className="btn" disabled={!stepOk2} onClick={() => setStep(3)}>Continuar</button></div>
            </div>
          )}

          {step === 3 && (
            <div className="card stack">
              <div className="field"><label htmlFor="n">Nombre completo</label><input id="n" value={form.clientName} onChange={(e) => setForm({ ...form, clientName: e.target.value })} autoComplete="name" /></div>
              <div className="two">
                <div className="field"><label htmlFor="p">WhatsApp / celular</label><input id="p" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="300 123 4567" autoComplete="tel" /></div>
                <div className="field"><label htmlFor="e">Correo (opcional)</label><input id="e" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" /></div>
              </div>
              <div className="field"><label htmlFor="o">Comentarios (opcional)</label><textarea id="o" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Tipo de piel, estilo que te gusta, número de personas…" /></div>
              {err && <p className="error" role="alert">{err}</p>}
              <div className="row"><button className="btn ghost" onClick={() => setStep(2)}>Atrás</button><button className="btn gold" disabled={!stepOk3 || busy} onClick={submit}>{busy ? "Enviando…" : "Solicitar cita"}</button></div>
            </div>
          )}
        </div>

        <aside className="card summary">
          <h3>Tu reserva</h3>
          {summary.lines.length ? <ul style={{ paddingLeft: 18 }}>{summary.lines.map((l, i) => <li key={i}>{l.name} <span className="muted">· {cop(l.price)}</span></li>)}</ul> : <p className="muted small">Aún no has elegido servicios.</p>}
          {date && time && <p className="small"><b>{prettyDate(date)}</b><br />{prettyTime(time)} · {LOCATION_LABEL[sel.locationType]}</p>}
          <div className="row spread"><span>Total</span><span className="price">{cop(summary.total)}</span></div>
          {info && <p className="small muted">Anticipo sugerido ({info.deposit_percent}%): {cop(Math.round((summary.total * Number(info.deposit_percent)) / 100))}</p>}
        </aside>
      </div>
    </main>
  );
}
