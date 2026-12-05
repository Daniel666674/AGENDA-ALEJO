export interface Service { id: number; name: string; description: string; category: string; duration_min: number; price_cop: number; image_url: string; active: number }
export interface PackageT { id: number; name: string; description: string; price_cop: number; image_url: string; active: number; duration_min: number; services: { serviceId: number; name: string; qty: number }[] }
export interface Extra { id: number; name: string; price_cop: number; extra_min: number; active: number }
export interface Catalog { services: Service[]; packages: PackageT[]; extras: Extra[] }
export interface Info { business_name: string; tagline: string; whatsapp: string; public_url: string; min_notice_hours: string; max_days_ahead: string; deposit_percent: string; wa_msg_reserva: string }
export type Status = "pendiente" | "confirmada" | "realizada" | "cancelada";
export type Location = "estudio" | "domicilio" | "locacion";
export interface Item { kind: string; name: string; price_cop: number; duration_min: number }
export interface Appointment {
  id: number; code: string; client_id: number; start_at: string; end_at: string; travel_min: number; status: Status;
  location_type: Location; address: string; total_cop: number; deposit_cop: number; notes: string; source: string;
  client_name: string; client_phone: string; client_email: string; items: Item[];
}
export interface Block { id: number; start_at: string; end_at: string; reason: string }
export interface Selection { packageId?: number; serviceIds: number[]; extraIds: number[]; locationType: Location }

const TOKEN_KEY = "agenda_token";
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string | null) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }

export async function api<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  const t = getToken();
  if (t && path.startsWith("/api/admin")) headers.Authorization = `Bearer ${t}`;
  const res = await fetch(path, { method: opts.method ?? "GET", headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path.startsWith("/api/admin")) { setToken(null); location.href = "/admin"; }
  if (!res.ok) throw new ApiError(res.status, (data as any).error ?? "Algo salió mal");
  return data as T;
}

export function selectionQuery(s: Selection, date: string): string {
  const p = new URLSearchParams({ date, locationType: s.locationType });
  if (s.packageId) p.set("packageId", String(s.packageId));
  if (s.serviceIds.length) p.set("serviceIds", s.serviceIds.join(","));
  if (s.extraIds.length) p.set("extraIds", s.extraIds.join(","));
  return p.toString();
}
