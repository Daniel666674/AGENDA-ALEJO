import { QrCode, useInfo } from "../components/ui";
import { baseUrl, waLink } from "../util";

export default function QrPage() {
  const info = useInfo();
  if (!info) return null;
  const base = baseUrl(info);
  const items = [
    { label: "Reservar cita", text: `${base}/reservar`, hint: "Para tarjetas, flyers y redes sociales." },
    { label: "Catálogo", text: `${base}/#catalogo`, hint: "Lleva directo a paquetes y precios." },
    { label: "Chat de WhatsApp", text: waLink(info.whatsapp, "Hola, quisiera información sobre maquillaje para mi boda."), hint: "Abre un chat con mensaje prellenado." },
  ];
  return (
    <div className="stack">
      <h1 style={{ fontSize: "2.2rem" }}>Códigos QR</h1>
      <p className="muted">Los QR apuntan a <b>{base}</b>. Si publicas la app en otra dirección, cámbiala en Ajustes → «Dirección pública» y los QR se actualizan solos.</p>
      <div className="grid cols">
        {items.map((i) => <div className="card center" key={i.label}><h3>{i.label}</h3><QrCode text={i.text} label={i.label} /><p className="small muted">{i.hint}</p></div>)}
      </div>
      <button className="btn ghost no-print" style={{ width: "fit-content" }} onClick={() => window.print()}>Imprimir</button>
      <p className="small muted">El QR de cada cita está dentro del detalle de la cita en la Agenda.</p>
    </div>
  );
}
