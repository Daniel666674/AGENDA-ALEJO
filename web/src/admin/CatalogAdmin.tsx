import { useState } from "react";
import { api, type Catalog, type Extra, type PackageT, type Service } from "../api";
import { Modal, useAsync } from "../components/ui";
import { cop, duration } from "../util";

type Tab = "servicios" | "paquetes" | "extras";

export default function CatalogAdmin() {
  const { data: cat, error, reload } = useAsync(() => api<Catalog>("/api/admin/catalog"));
  const [tab, setTab] = useState<Tab>("servicios");
  const [edit, setEdit] = useState<{ kind: Tab; item: any } | null>(null);
  const done = () => { setEdit(null); reload(); };
  const del = async (kind: Tab, id: number) => {
    if (!confirm("¿Eliminar? Si ya se usó en citas, mejor desactívalo.")) return;
    try { await api(`/api/admin/${kind}/${id}`, { method: "DELETE" }); reload(); } catch (e: any) { alert(e.message); }
  };
  return (
    <div className="stack">
      <div className="row spread"><h1 style={{ fontSize: "2.2rem" }}>Catálogo</h1><button className="btn sm" onClick={() => setEdit({ kind: tab, item: null })}>+ Agregar</button></div>
      {error && <p className="error">{error}</p>}
      <div className="tabs">{(["servicios", "paquetes", "extras"] as Tab[]).map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
      <div className="table-wrap"><table className="table">
        <thead><tr><th>Nombre</th>{tab === "servicios" && <th>Categoría</th>}{tab !== "extras" && <th>Duración</th>}{tab === "extras" && <th>Tiempo extra</th>}<th>Precio</th><th>Estado</th><th></th></tr></thead>
        <tbody>
          {tab === "servicios" && cat?.services.map((s) => <Row key={s.id} name={s.name} sub={s.description} cols={[s.category, duration(s.duration_min)]} price={s.price_cop} active={!!s.active} onEdit={() => setEdit({ kind: tab, item: s })} onDel={() => del(tab, s.id)} />)}
          {tab === "paquetes" && cat?.packages.map((p) => <Row key={p.id} name={p.name} sub={p.services.map((s) => `${s.qty > 1 ? s.qty + "× " : ""}${s.name}`).join(" + ")} cols={[duration(p.duration_min)]} price={p.price_cop} active={!!p.active} onEdit={() => setEdit({ kind: tab, item: p })} onDel={() => del(tab, p.id)} />)}
          {tab === "extras" && cat?.extras.map((x) => <Row key={x.id} name={x.name} cols={[x.extra_min ? duration(x.extra_min) : "—"]} price={x.price_cop} active={!!x.active} onEdit={() => setEdit({ kind: tab, item: x })} onDel={() => del(tab, x.id)} />)}
        </tbody>
      </table></div>
      {edit?.kind === "servicios" && <ServiceForm item={edit.item} onClose={() => setEdit(null)} onSaved={done} />}
      {edit?.kind === "paquetes" && cat && <PackageForm item={edit.item} services={cat.services} onClose={() => setEdit(null)} onSaved={done} />}
      {edit?.kind === "extras" && <ExtraForm item={edit.item} onClose={() => setEdit(null)} onSaved={done} />}
    </div>
  );
}

function Row({ name, sub, cols, price, active, onEdit, onDel }: { name: string; sub?: string; cols: string[]; price: number; active: boolean; onEdit: () => void; onDel: () => void }) {
  return (
    <tr style={{ opacity: active ? 1 : 0.55 }}>
      <td><b>{name}</b>{sub && <div className="small muted">{sub}</div>}</td>
      {cols.map((c, i) => <td key={i}>{c}</td>)}
      <td>{cop(price)}</td><td>{active ? <span className="tag">Activo</span> : <span className="tag">Oculto</span>}</td>
      <td><div className="row"><button className="btn ghost sm" onClick={onEdit}>Editar</button><button className="btn ghost sm" onClick={onDel} aria-label={`Eliminar ${name}`}>🗑</button></div></td>
    </tr>
  );
}

function useSave(path: string, id: number | undefined, onSaved: () => void) {
  const [err, setErr] = useState("");
  const save = async (body: object) => {
    try { await api(id ? `${path}/${id}` : path, { method: id ? "PUT" : "POST", body }); onSaved(); } catch (e: any) { setErr(e.message); }
  };
  return { err, save };
}

function ServiceForm({ item, onClose, onSaved }: { item: Service | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: item?.name ?? "", description: item?.description ?? "", category: item?.category ?? "Maquillaje", durationMin: item?.duration_min ?? 60, priceCop: item?.price_cop ?? 0, active: item ? !!item.active : true });
  const { err, save } = useSave("/api/admin/services", item?.id, onSaved);
  return (
    <Modal title={item ? "Editar servicio" : "Nuevo servicio"} onClose={onClose}>
      <div className="field"><label>Nombre</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
      <div className="field"><label>Descripción</label><textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
      <div className="two">
        <div className="field"><label>Categoría</label><input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></div>
        <div className="field"><label>Duración (minutos)</label><input type="number" min={5} step={5} value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: Number(e.target.value) })} /></div>
      </div>
      <div className="field"><label>Precio (COP)</label><input type="number" min={0} step={5000} value={f.priceCop} onChange={(e) => setF({ ...f, priceCop: Number(e.target.value) })} /></div>
      <label className="check field"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Visible para reservas</label>
      {err && <p className="error">{err}</p>}<button className="btn" onClick={() => save(f)}>Guardar</button>
    </Modal>
  );
}

function PackageForm({ item, services, onClose, onSaved }: { item: PackageT | null; services: Service[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: item?.name ?? "", description: item?.description ?? "", priceCop: item?.price_cop ?? 0, active: item ? !!item.active : true });
  const [qty, setQty] = useState<Record<number, number>>(Object.fromEntries((item?.services ?? []).map((s) => [s.serviceId, s.qty])));
  const { err, save } = useSave("/api/admin/packages", item?.id, onSaved);
  const list = Object.entries(qty).filter(([, q]) => q > 0).map(([id, q]) => ({ serviceId: Number(id), qty: q }));
  const sum = list.reduce((a, l) => a + (services.find((s) => s.id === l.serviceId)?.price_cop ?? 0) * l.qty, 0);
  return (
    <Modal title={item ? "Editar paquete" : "Nuevo paquete"} onClose={onClose}>
      <div className="field"><label>Nombre</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
      <div className="field"><label>Descripción</label><textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
      <div className="field"><label>Servicios incluidos (cantidad)</label>
        {services.map((s) => <div className="row spread" key={s.id} style={{ marginBottom: 6 }}><span>{s.name} <span className="small muted">· {duration(s.duration_min)}</span></span>
          <input type="number" min={0} max={20} style={{ width: 80 }} value={qty[s.id] ?? 0} onChange={(e) => setQty({ ...qty, [s.id]: Number(e.target.value) })} aria-label={`Cantidad de ${s.name}`} /></div>)}</div>
      <div className="field"><label>Precio del paquete (COP)</label><input type="number" min={0} step={5000} value={f.priceCop} onChange={(e) => setF({ ...f, priceCop: Number(e.target.value) })} />
        <span className="small muted">Por separado costaría {cop(sum)}</span></div>
      <label className="check field"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Visible para reservas</label>
      {err && <p className="error">{err}</p>}<button className="btn" disabled={!list.length} onClick={() => save({ ...f, services: list })}>Guardar</button>
    </Modal>
  );
}

function ExtraForm({ item, onClose, onSaved }: { item: Extra | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: item?.name ?? "", priceCop: item?.price_cop ?? 0, extraMin: item?.extra_min ?? 0, active: item ? !!item.active : true });
  const { err, save } = useSave("/api/admin/extras", item?.id, onSaved);
  return (
    <Modal title={item ? "Editar extra" : "Nuevo extra"} onClose={onClose}>
      <div className="field"><label>Nombre</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
      <div className="two">
        <div className="field"><label>Precio (COP)</label><input type="number" min={0} step={5000} value={f.priceCop} onChange={(e) => setF({ ...f, priceCop: Number(e.target.value) })} /></div>
        <div className="field"><label>Minutos adicionales</label><input type="number" min={0} step={5} value={f.extraMin} onChange={(e) => setF({ ...f, extraMin: Number(e.target.value) })} /></div>
      </div>
      <label className="check field"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Visible para reservas</label>
      {err && <p className="error">{err}</p>}<button className="btn" onClick={() => save(f)}>Guardar</button>
    </Modal>
  );
}
