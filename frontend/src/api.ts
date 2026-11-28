const BASE: string = (import.meta as any).env?.VITE_API_URL ?? 'http://localhost:3000/api';

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = localStorage.getItem('token');
  const res = await fetch(BASE + path, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 401 && token && !path.startsWith('/auth/login')) {
    localStorage.removeItem('token');
    location.href = '/login';
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(Array.isArray(data?.message) ? data.message.join(', ') : data?.message ?? 'Erreur serveur');
  return data as T;
}

export async function openPdf(path: string) {
  const token = localStorage.getItem('token');
  const r = await fetch(BASE + path, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error('PDF indisponible');
  window.open(URL.createObjectURL(await r.blob()), '_blank');
}
