import { useState } from "react";
import { api } from "../api";
import { Modal, useAsync } from "../components/ui";
import { prettyDate, waLink } from "../util";

interface Client { id: number; name: string; phone: string; email: string; notes: string; appointments: number; last_appointment: string | null }

export default function Clients() {
  const { data, error, reload } = useAsync(() => api<Client[]>("/api/admin/clients"));
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Client | null>(null);
  const rows = (data ?? []).filter((c) => (c.name + c.phone).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="stack">
      <h1 style={{ fontSize: "2.2rem" }}>Clientas</h1>
      <input placeholder="Buscar por nombre o teléfono…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" style={{ maxWidth: 360 }} />
      {error && <p className="error">{error}</p>}
      <div className="table-wrap"><table className="table">
        <thead><tr><th>Nombre</th><th>Contacto</th><th>Citas</th><th>Última</th><th></th></tr></thead>
        <tbody>{rows.map((c) => (
          <tr key={c.id}><td><b>{c.name}</b>{c.notes && <div className="small muted">{c.notes}</div>}</td><td>{c.phone}<div className="small muted">{c.email}</div></td>
            <td>{c.appointments}</td><td>{c.last_appointment ? prettyDate(c.last_appointment.slice(0, 10)) : "—"}</td>
            <td><div className="row"><a className="btn wa sm" target="_blank" rel="noreferrer" href={waLink(c.phone, `Hola ${c.name} 💗`)}>WhatsApp</a><button className="btn ghost sm" onClick={() => setEdit(c)}>Editar</button></div></td></tr>
        ))}</tbody>
      </table></div>
      {!rows.length && <p className="muted">Aún no hay clientas. Aparecerán al crear citas.</p>}
      {edit && <EditClient c={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </div>
  );
}

function EditClient({ c, onClose, onSaved }: { c: Client; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: c.name, email: c.email, notes: c.notes });
  return (
    <Modal title="Editar clienta" onClose={onClose}>
      <div className="field"><label>Nombre</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
      <div className="field"><label>Correo</label><input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
      <div className="field"><label>Notas (tipo de piel, alergias, preferencias)</label><textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
      <button className="btn" onClick={() => api(`/api/admin/clients/${c.id}`, { method: "PUT", body: f }).then(onSaved)}>Guardar</button>
    </Modal>
  );
}
