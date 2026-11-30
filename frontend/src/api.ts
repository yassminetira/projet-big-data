const BASE: string = (import.meta as any).env?.VITE_API_URL ?? 'http://localhost:3000/api';

async function send(path: string, init: RequestInit): Promise<Response> {
  const token = localStorage.getItem('token');
  let res: Response;
  try {
    res = await fetch(BASE + path, { ...init, headers: { ...((init.headers as any) ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  } catch {
    throw new Error("Impossible de joindre le serveur. Vérifiez que l'API est démarrée.");
  }
  if (res.status === 401 && token && !path.startsWith('/auth/login')) {
    localStorage.removeItem('token');
    try { sessionStorage.setItem('redirect', location.pathname); } catch { /* ignore */ }
    location.href = '/login';
  }
  return res;
}

const message = (data: any) => (Array.isArray(data?.message) ? data.message.join(', ') : data?.message ?? 'Erreur serveur');

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const hasBody = opts.body !== undefined;
  const res = await send(path, {
    method: opts.method ?? (hasBody ? 'POST' : 'GET'),
    headers: hasBody ? { 'Content-Type': 'application/json' } : {},
    body: hasBody ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(message(data));
  return data as T;
}

/** Envoie un fichier (multipart, champ "file"). */
export async function upload<T = any>(path: string, file: File): Promise<T> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await send(path, { method: 'POST', body: fd });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(res.status === 413 ? 'Fichier trop volumineux (8 Mo maximum)' : message(data));
  return data as T;
}

export async function blobUrl(path: string) {
  const res = await send(path, {});
  if (!res.ok) throw new Error('Document indisponible');
  return URL.createObjectURL(await res.blob());
}

export async function openPdf(path: string) {
  const w = window.open('', '_blank');
  try {
    const url = await blobUrl(path);
    if (w) w.location.href = url; else window.location.href = url;
  } catch (e) { w?.close(); throw e; }
}

export async function downloadFile(path: string, name: string) {
  const url = await blobUrl(path);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
