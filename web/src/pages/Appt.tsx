import { useParams, Link, useOutletContext } from "react-router-dom";
import { api, type Info, type Status } from "../api";
import { QrCode, useAsync } from "../components/ui";
import { baseUrl, cop, LOCATION_LABEL, prettyDate, prettyTime, STATUS_LABEL } from "../util";

interface View { code: string; status: Status; start_at: string; end_at: string; location_type: "estudio" | "domicilio" | "locacion"; address: string; total_cop: number; deposit_cop: number; client_name: string; items: { name: string; price_cop: number }[] }

export default function Appt() {
  const { code } = useParams();
  const info = useOutletContext<Info | null>();
  const { data: a, error } = useAsync(() => api<View>(`/api/public/bookings/${code}`), [code]);
  return (
    <main className="container" style={{ padding: "40px 0" }}>
      <div className="card stack" style={{ maxWidth: 560, margin: "0 auto" }}>
        {error && <p className="error">{error}</p>}
        {a && <>
          <div className="row spread"><h1 style={{ fontSize: "2rem" }}>Cita {a.code}</h1><span className={`badge ${a.status}`}>{STATUS_LABEL[a.status]}</span></div>
          <p><b>{a.client_name}</b><br />{prettyDate(a.start_at.slice(0, 10))} · {prettyTime(a.start_at.slice(11))}<br />{LOCATION_LABEL[a.location_type]}{a.address ? ` — ${a.address}` : ""}</p>
          <ul>{a.items.map((i, k) => <li key={k}>{i.name} <span className="muted">· {cop(i.price_cop)}</span></li>)}</ul>
          <div className="row spread"><span>Total</span><span className="price">{cop(a.total_cop)}</span></div>
          {a.deposit_cop > 0 && <p className="small muted">Abono recibido: {cop(a.deposit_cop)} · Saldo: {cop(a.total_cop - a.deposit_cop)}</p>}
          <div style={{ display: "grid", placeItems: "center" }}><QrCode text={`${baseUrl(info)}/cita/${a.code}`} size={180} label={`cita-${a.code}`} /></div>
        </>}
        <Link to="/" className="btn ghost">Ir al inicio</Link>
      </div>
    </main>
  );
}
