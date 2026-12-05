import { Link, Outlet } from "react-router-dom";
import { useInfo, WhatsAppIcon } from "../components/ui";
import { waLink } from "../util";

export default function PublicLayout() {
  const info = useInfo();
  const name = info?.business_name ?? "Atelier Nupcial";
  return (
    <>
      <header className="topbar">
        <div className="container row spread">
          <Link to="/" className="brand"><img src="/logo.svg" alt="" />{name}</Link>
          <nav className="row">
            <a href="/#catalogo" className="btn ghost sm">Catálogo</a>
            <Link to="/reservar" className="btn sm">Reservar</Link>
          </nav>
        </div>
      </header>
      <Outlet context={info} />
      <footer className="site">
        <div className="container">
          <div className="gold-line" />
          <p>{name} · {info?.tagline}</p>
          <Link to="/admin" className="muted small">Acceso privado</Link>
        </div>
      </footer>
      {info && (
        <a className="wa-float" href={waLink(info.whatsapp, `Hola ${name}, quisiera información sobre maquillaje para mi boda.`)} target="_blank" rel="noreferrer" aria-label="Escribir por WhatsApp">
          <WhatsAppIcon />
        </a>
      )}
    </>
  );
}
