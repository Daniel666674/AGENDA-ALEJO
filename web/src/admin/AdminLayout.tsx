import { useState, type FormEvent } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { api, getToken, setToken } from "../api";

export function AdminLogin({ onOk }: { onOk: () => void }) {
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    try { const r = await api<{ token: string }>("/api/auth/login", { method: "POST", body: { password } }); setToken(r.token); onOk(); }
    catch (x: any) { setErr(x.message); }
  }
  return (
    <main className="container" style={{ padding: "64px 0", maxWidth: 420 }}>
      <form className="card stack center" onSubmit={submit}>
        <img src="/logo.svg" alt="" width={72} height={72} style={{ margin: "0 auto" }} />
        <h1 style={{ fontSize: "2rem" }}>Panel privado</h1>
        <div className="field" style={{ textAlign: "left" }}><label htmlFor="pw">Contraseña</label><input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus autoComplete="current-password" /></div>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn" type="submit">Entrar</button>
      </form>
    </main>
  );
}

export default function AdminLayout() {
  const [logged, setLogged] = useState(!!getToken());
  const nav = useNavigate();
  if (!logged) return <AdminLogin onOk={() => setLogged(true)} />;
  const links: [string, string][] = [["agenda", "📅 Agenda"], ["catalogo", "💄 Catálogo"], ["clientas", "👰 Clientas"], ["qr", "▦ Códigos QR"], ["ajustes", "⚙ Ajustes"]];
  return (
    <div className="admin">
      <nav className="side" aria-label="Panel">
        <a className="brand" href="/"><img src="/logo.svg" alt="Ver sitio" /><span>Panel</span></a>
        {links.map(([to, label]) => <NavLink key={to} to={`/admin/${to}`} className={({ isActive }) => `nav ${isActive ? "active" : ""}`}>{label}</NavLink>)}
        <button className="btn ghost sm" style={{ marginTop: "auto" }} onClick={() => { setToken(null); setLogged(false); nav("/admin"); }}>Salir</button>
      </nav>
      <div className="main"><Outlet /></div>
    </div>
  );
}
