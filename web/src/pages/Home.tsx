import { Link, useOutletContext } from "react-router-dom";
import { api, type Catalog, type Info } from "../api";
import { useAsync } from "../components/ui";
import { cop, duration, waLink } from "../util";

export default function Home() {
  const info = useOutletContext<Info | null>();
  const { data: cat, error } = useAsync(() => api<Catalog>("/api/public/catalog"));
  const categories = cat ? [...new Set(cat.services.map((s) => s.category))] : [];
  return (
    <main>
      <section className="hero">
        <div className="container">
          <img src="/logo.svg" alt="" width={96} height={96} />
          <h1>{info?.business_name ?? "Atelier Nupcial"}</h1>
          <div className="gold-line" />
          <p>{info?.tagline ?? "Maquillaje profesional para bodas"}. Agenda tu prueba y el día más importante, en el estudio, a domicilio o en el lugar de tu boda.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link to="/reservar" className="btn gold">Reservar mi cita</Link>
            {info && <a className="btn wa" target="_blank" rel="noreferrer" href={waLink(info.whatsapp, "Hola, quisiera información sobre maquillaje para mi boda.")}>Escribir por WhatsApp</a>}
          </div>
        </div>
      </section>

      <section className="block" id="catalogo">
        <div className="container">
          <h2 className="center">Nuestros paquetes</h2>
          {error && <p className="error">{error}</p>}
          <div className="grid cols">
            {cat?.packages.map((p) => (
              <article className="card" key={p.id}>
                <span className="tag">Paquete</span>
                <h3>{p.name}</h3>
                <p className="muted">{p.description}</p>
                <ul className="small muted">{p.services.map((s) => <li key={s.serviceId}>{s.qty > 1 ? `${s.qty} × ` : ""}{s.name}</li>)}</ul>
                <div className="row spread"><span className="price">{cop(p.price_cop)}</span><span className="small muted">{duration(p.duration_min)}</span></div>
                <Link to={`/reservar?paquete=${p.id}`} className="btn sm" style={{ marginTop: 12 }}>Reservar</Link>
              </article>
            ))}
          </div>

          <h2 className="center" style={{ marginTop: 48 }}>Servicios individuales</h2>
          {categories.map((c) => (
            <div key={c}>
              <h3>{c}</h3>
              <div className="grid cols" style={{ marginBottom: 24 }}>
                {cat!.services.filter((s) => s.category === c).map((s) => (
                  <article className="card" key={s.id}>
                    <h3>{s.name}</h3>
                    <p className="muted small">{s.description}</p>
                    <div className="row spread"><span className="price">{cop(s.price_cop)}</span><span className="small muted">{duration(s.duration_min)}</span></div>
                    <Link to={`/reservar?servicio=${s.id}`} className="btn ghost sm" style={{ marginTop: 12 }}>Reservar</Link>
                  </article>
                ))}
              </div>
            </div>
          ))}

          {!!cat?.extras.length && (
            <>
              <h3>Complementos</h3>
              <div className="row">{cat.extras.map((e) => <span key={e.id} className="tag">{e.name} · {cop(e.price_cop)}</span>)}</div>
            </>
          )}
          {info && <p className="notice center" style={{ marginTop: 32 }}>Para separar tu fecha se solicita un anticipo del {info.deposit_percent}%. Los precios están en pesos colombianos (COP).</p>}
        </div>
      </section>
    </main>
  );
}
