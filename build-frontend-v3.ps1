# Frontend v3 (Lot 1) : ecrit/patche les fichiers de <Root>\frontend. Aucune nouvelle dependance.
param([string]$Root = (Get-Location).Path, [switch]$NoStart)
$ErrorActionPreference = 'Stop'
if ('é'.Length -ne 1) { throw 'Enregistre ce script en UTF-8 AVEC BOM (voir la commande de conversion).' }
$Utf8 = New-Object System.Text.UTF8Encoding $false
function W([string]$Rel, [string]$Content) {
    $p = Join-Path $Root $Rel
    New-Item -ItemType Directory -Force -Path (Split-Path $p) | Out-Null
    [System.IO.File]::WriteAllText($p, ($Content.Replace("`r`n", "`n").TrimEnd() + "`n"), $Utf8)
    Write-Host "  + $Rel"
}
function Patch([string]$Rel, [string]$Old, [string]$New) {
    $p = Join-Path $Root $Rel
    $t = [System.IO.File]::ReadAllText($p, $Utf8)
    if ($t.Contains($New)) { Write-Host "  = $Rel (deja applique)"; return }
    if (-not $t.Contains($Old)) { Write-Host "  ! $Rel : texte introuvable, patch ignore" -ForegroundColor Yellow; return }
    [System.IO.File]::WriteAllText($p, $t.Replace($Old, $New), $Utf8)
    Write-Host "  ~ $Rel"
}
Write-Host "Ecriture du frontend v3 dans $Root ..." -ForegroundColor Cyan

# ---------- Patches sur les fichiers v2 ----------
# Bug v2 : le Modal remettait le focus dans le 1er champ a chaque frappe (onClose change a chaque rendu).
Patch 'frontend\src\ui.tsx' "export function Modal({ open, title, description, onClose, children, wide }: any) {" "export function Modal({ open, title, description, onClose, children, wide }: any) {`n  const closeRef = useRef(onClose);`n  closeRef.current = onClose;"
Patch 'frontend\src\ui.tsx' "const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();" "const esc = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();"
Patch 'frontend\src\ui.tsx' "  }, [open, onClose]);" "  }, [open]);"
Patch 'frontend\src\icons.tsx' "  trend: 'M23 6l-9.5 9.5-5-5L1 18 M17 6h6v6'," "  trend: 'M23 6l-9.5 9.5-5-5L1 18 M17 6h6v6',`n  sliders: 'M4 21v-7 M4 10V3 M12 21v-9 M12 8V3 M20 21v-5 M20 12V3 M1 14h6 M9 8h6 M17 16h6',`n  tag: 'M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z M7 7h.01',`n  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',`n  key: 'M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4',`n  copy: 'M20 9h-9a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2z M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',`n  send: 'M22 2L11 13 M22 2l-7 20-4-9-9-4z',"
Patch 'frontend\src\pages\Dashboard.tsx' "StatCard, YEAR, fmtDate" "StatCard, fmtDate"
Patch 'frontend\src\pages\Dashboard.tsx' "import { useAuth } from '../auth';" "import { useAuth } from '../auth';`nimport { useSchool } from '../school';"
Patch 'frontend\src\pages\Dashboard.tsx' "  const role = user.role;" "  const role = user.role;`n  const { year: YEAR } = useSchool();"
Patch 'frontend\src\pages\Login.tsx' "try { await login(email.trim(), password); nav('/'); }" "try { await login(email.trim(), password); const r = sessionStorage.getItem('redirect'); sessionStorage.removeItem('redirect'); nav(r || '/'); }"

# ---------- Socle ----------
W 'frontend\src\api.ts' @'
const BASE: string = (import.meta as any).env?.VITE_API_URL ?? 'http://localhost:3000/api';

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = localStorage.getItem('token');
  const hasBody = opts.body !== undefined;
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method: opts.method ?? (hasBody ? 'POST' : 'GET'),
      headers: { ...(hasBody ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: hasBody ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new Error("Impossible de joindre le serveur. Vérifiez que l'API est démarrée.");
  }
  if (res.status === 401 && token && !path.startsWith('/auth/login')) {
    localStorage.removeItem('token');
    try { sessionStorage.setItem('redirect', location.pathname); } catch { /* ignore */ }
    location.href = '/login';
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(Array.isArray(data?.message) ? data.message.join(', ') : data?.message ?? 'Erreur serveur');
  return data as T;
}

export async function blobUrl(path: string) {
  const token = localStorage.getItem('token');
  const r = await fetch(BASE + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!r.ok) throw new Error('Document indisponible');
  return URL.createObjectURL(await r.blob());
}

export async function openPdf(path: string) {
  const w = window.open('', '_blank');
  try {
    const url = await blobUrl(path);
    if (w) w.location.href = url; else window.location.href = url;
  } catch (e) { w?.close(); throw e; }
}
'@

W 'frontend\src\school.tsx' @'
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';
import { useAuth } from './auth';

const Ctx = createContext<any>({ year: '2026-2027' });
export const useSchool = () => useContext(Ctx);

export function SchoolProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [school, setSchool] = useState<any>(null);
  const load = useCallback(() => {
    if (!user || user.role === 'SUPER_ADMIN') { setSchool(null); return; }
    api('/school').then(setSchool).catch(() => { /* garde la valeur par defaut */ });
  }, [user?.id, user?.role]);
  useEffect(() => { load(); }, [load]);
  return <Ctx.Provider value={{ year: school?.currentYear ?? '2026-2027', name: school?.name, reload: load, setSchool }}>{children}</Ctx.Provider>;
}
'@

W 'frontend\src\main.tsx' @'
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './auth';
import { SchoolProvider } from './school';
import { ThemeProvider } from './theme';
import { ToastProvider } from './toast';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <SchoolProvider>
              <App />
            </SchoolProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
'@

W 'frontend\src\ui2.tsx' @'
import { ReactNode, useState } from 'react';
import { cx, inp } from './ui';

export const ta = 'min-h-24 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/25';

export function genPassword(len = 12) {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let out = '';
  while (out.length < len) {
    for (const x of crypto.getRandomValues(new Uint8Array(len))) if (x < 224 && out.length < len) out += A[x % A.length];
  }
  return out;
}

export const copyText = (t: string) => navigator.clipboard?.writeText(t);

export function Tabs({ tabs, value, onChange }: any) {
  return (
    <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t: any) => (
        <button key={t.value} role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)}
          className={cx('relative h-11 shrink-0 px-4 text-sm font-medium transition-colors', value === t.value ? 'text-ink' : 'text-muted hover:text-ink')}>
          {t.label}
          {t.count != null && <span className="ml-2 rounded-md bg-surface2 px-1.5 py-0.5 text-xs">{t.count}</span>}
          {value === t.value && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded bg-brand" />}
        </button>
      ))}
    </div>
  );
}

export const FieldGroup = ({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) => (
  <div>
    <span className="mb-1.5 block text-[13px] font-medium text-ink">{label}{required && <span className="text-danger" aria-hidden="true"> *</span>}</span>
    {children}
  </div>
);

export function CheckList({ items, value, onChange, empty = 'Aucun élément' }: any) {
  const [q, setQ] = useState('');
  const list = items.filter((i: any) => `${i.label} ${i.sub ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v: string) => v !== id) : [...value, id]);
  const allOn = list.length > 0 && list.every((i: any) => value.includes(i.id));
  const toggleAll = () => onChange(allOn ? value.filter((v: string) => !list.some((i: any) => i.id === v)) : [...new Set([...value, ...list.map((i: any) => i.id)])]);
  return (
    <div className="rounded-lg border border-line">
      <div className="flex items-center gap-2 border-b border-line p-2">
        <input className={inp} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrer..." aria-label="Filtrer la liste" />
        <button type="button" onClick={toggleAll} className="whitespace-nowrap px-2 text-xs font-medium text-teal-700 hover:underline dark:text-teal-300">{allOn ? 'Tout retirer' : 'Tout choisir'}</button>
      </div>
      <ul className="max-h-48 overflow-y-auto p-1">
        {list.length === 0 && <li className="px-3 py-3 text-sm text-muted">{empty}</li>}
        {list.map((i: any) => (
          <li key={i.id}>
            <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 text-sm hover:bg-surface2">
              <input type="checkbox" className="h-4 w-4 accent-teal-500" checked={value.includes(i.id)} onChange={() => toggle(i.id)} />
              <span className="min-w-0 flex-1 truncate text-ink">{i.label}</span>
              {i.sub && <span className="text-xs text-muted">{i.sub}</span>}
            </label>
          </li>
        ))}
      </ul>
      <div className="border-t border-line px-3 py-1.5 text-xs text-muted">{value.length} sélectionné(s)</div>
    </div>
  );
}
'@

W 'frontend\src\Layout.tsx' @'
import { ReactNode, useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import { useSchool } from './school';
import { useTheme } from './theme';
import { Icon } from './icons';
import { Avatar, Menu, ROLE_LABEL, cx, useApi } from './ui';

type Item = { to: string; label: string; icon: string };
type Group = { title: string; items: Item[] };
const I = {
  dash: { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  students: { to: '/students', label: 'Élèves', icon: 'users' },
  classes: { to: '/classes', label: 'Classes', icon: 'book' },
  subjects: { to: '/subjects', label: 'Matières', icon: 'file' },
  grades: { to: '/grades', label: 'Notes', icon: 'clipboard' },
  payments: { to: '/payments', label: 'Paiements', icon: 'wallet' },
  fees: { to: '/fees', label: 'Tarifs', icon: 'tag' },
  messages: { to: '/messages', label: 'Messagerie', icon: 'message' },
  users: { to: '/users', label: 'Utilisateurs', icon: 'user' },
  settings: { to: '/settings', label: 'Paramètres', icon: 'sliders' },
  schools: { to: '/schools', label: 'Établissements', icon: 'school' },
};

export function groupsFor(role: string): Group[] {
  const g = (title: string, ...items: Item[]): Group => ({ title, items });
  switch (role) {
    case 'SUPER_ADMIN': return [g('Plateforme', I.dash, I.schools)];
    case 'ADMIN': return [g('Vue générale', I.dash), g('Vie scolaire', I.students, I.classes, I.subjects), g('Pédagogie', I.grades), g('Administration', I.payments, I.fees), g('Communication', I.messages), g('Configuration', I.users, I.settings)];
    case 'TEACHER': return [g('Vue générale', I.dash), g('Vie scolaire', I.students, I.classes), g('Pédagogie', I.grades), g('Communication', I.messages)];
    case 'ACCOUNTANT': return [g('Vue générale', I.dash), g('Vie scolaire', I.students), g('Administration', I.payments, I.fees), g('Communication', I.messages)];
    case 'PARENT': return [g('Vue générale', I.dash), g('Mon espace', { ...I.students, label: 'Mes enfants' }, I.payments), g('Communication', I.messages)];
    default: return [g('Vue générale', I.dash), g('Mon espace', { ...I.students, label: 'Mon profil' }), g('Communication', I.messages)];
  }
}

export default function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { year, name } = useSchool();
  const { theme, toggle } = useTheme();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem('collapsed') === '1'; } catch { return false; } });
  const [drawer, setDrawer] = useState(false);
  const groups = groupsFor(user.role);
  const flat = groups.flatMap((x) => x.items);
  const current = pathname.startsWith('/receipts') ? 'Reçu' : flat.find((i) => pathname.startsWith(i.to))?.label ?? 'Dashboard';
  const isPlatform = user.role === 'SUPER_ADMIN';
  const inbox = useApi<any[]>(isPlatform ? null : '/messages/inbox');
  const unread = inbox.data?.filter((r) => !r.readAt).length ?? 0;

  useEffect(() => { try { localStorage.setItem('collapsed', collapsed ? '1' : '0'); } catch { /* ignore */ } }, [collapsed]);
  useEffect(() => { setDrawer(false); if (!isPlatform) inbox.reload(); }, [pathname]);

  const lab = collapsed ? 'lg:hidden' : '';
  const fullName = `${user.firstName} ${user.lastName}`;
  const schoolName = name ?? user.schoolName ?? 'Administration';

  return (
    <div className="min-h-screen">
      {drawer && <div className="anim-fade fixed inset-0 z-30 bg-slate-900/50 lg:hidden" onClick={() => setDrawer(false)} />}
      <aside aria-label="Navigation principale"
        className={cx('fixed inset-y-0 left-0 z-40 flex w-[264px] flex-col bg-side text-white transition-all duration-200 lg:translate-x-0',
          drawer ? 'translate-x-0' : '-translate-x-full', collapsed ? 'lg:w-[72px]' : 'lg:w-[264px]')}>
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand text-white"><Icon name="cap" size={20} /></span>
          <span className={cx('text-lg font-semibold', lab)}>EduSchool</span>
        </div>
        <div className="px-3 pt-4">
          <div className="flex items-center gap-3 rounded-xl bg-white/5 p-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10 text-xs font-bold">
              {schoolName.split(' ').slice(0, 2).map((p: string) => p[0]).join('').toUpperCase()}
            </span>
            <div className={cx('min-w-0', lab)}>
              <div className="truncate text-sm font-medium">{schoolName}</div>
              <div className="text-xs text-slate-400">{isPlatform ? 'Plateforme' : 'Établissement actuel'}</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-5">
          {groups.map((grp) => (
            <div key={grp.title}>
              <div className={cx('mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400', lab)}>{grp.title}</div>
              <div className="space-y-0.5">
                {grp.items.map((it) => (
                  <NavLink key={it.to} to={it.to} title={it.label}
                    className={({ isActive }) => cx('relative flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-150',
                      isActive ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white')}>
                    {({ isActive }) => (
                      <>
                        {isActive && <span className="absolute bottom-2 left-0 top-2 w-1 rounded-r bg-brand" />}
                        <Icon name={it.icon} /><span className={lab}>{it.label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      <div className={cx('transition-all duration-200', collapsed ? 'lg:pl-[72px]' : 'lg:pl-[264px]')}>
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur sm:px-6">
          <button aria-label="Ouvrir ou fermer le menu" className="grid h-10 w-10 place-items-center rounded-lg text-muted hover:bg-surface2"
            onClick={() => (window.innerWidth >= 1024 ? setCollapsed(!collapsed) : setDrawer(true))}>
            <Icon name="menu" />
          </button>
          <nav aria-label="Fil d'Ariane" className="min-w-0 truncate text-sm text-muted">
            <span className="hidden sm:inline">{schoolName} / </span><span className="font-medium text-ink">{current}</span>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            {!isPlatform && <span className="mr-2 hidden items-center rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-muted md:inline-flex">Année {year}</span>}
            <button onClick={toggle} aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
              className="grid h-10 w-10 place-items-center rounded-lg text-muted hover:bg-surface2">
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
            </button>
            {!isPlatform && (
              <Link to="/messages" aria-label={`Messages non lus : ${unread}`} className="relative grid h-10 w-10 place-items-center rounded-lg text-muted hover:bg-surface2">
                <Icon name="bell" />
                {unread > 0 && <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{unread}</span>}
              </Link>
            )}
            <Menu label="Menu du profil" buttonClass="ml-1 flex items-center gap-2 rounded-lg p-1 hover:bg-surface2"
              button={<><Avatar name={fullName} size={32} /><span className="hidden pr-2 text-left sm:block"><span className="block text-sm font-medium leading-4 text-ink">{user.firstName}</span><span className="text-xs text-muted">{ROLE_LABEL[user.role]}</span></span></>}
              header={<><div className="text-sm font-medium text-ink">{fullName}</div><div className="text-xs text-muted">{user.email}</div></>}
              items={[{ label: 'Déconnexion', icon: 'logout', onClick: logout }]} />
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] p-4 sm:p-6 lg:p-8">
          <div key={pathname} className="anim-fade">{children}</div>
        </main>
      </div>
    </div>
  );
}
'@

W 'frontend\src\App.tsx' @'
import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import Layout, { groupsFor } from './Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Students from './pages/Students';
import Classes from './pages/Classes';
import Subjects from './pages/Subjects';
import Grades from './pages/Grades';
import Payments from './pages/Payments';
import Fees from './pages/Fees';
import Messages from './pages/Messages';
import Users from './pages/Users';
import Settings from './pages/Settings';
import Receipt from './pages/Receipt';
import Schools from './pages/Schools';

const PAGES: Record<string, JSX.Element> = {
  '/dashboard': <Dashboard />, '/students': <Students />, '/classes': <Classes />, '/subjects': <Subjects />,
  '/grades': <Grades />, '/payments': <Payments />, '/fees': <Fees />, '/messages': <Messages />,
  '/users': <Users />, '/settings': <Settings />, '/schools': <Schools />,
};

function ToLogin() {
  const { pathname } = useLocation();
  useEffect(() => { if (pathname !== '/login') { try { sessionStorage.setItem('redirect', pathname); } catch { /* ignore */ } } }, [pathname]);
  return <Navigate to="/login" replace />;
}

export default function App() {
  const { user, ready } = useAuth();
  if (!ready) return <div className="grid min-h-screen place-items-center text-muted">Chargement...</div>;
  if (!user) return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="*" element={<ToLogin />} />
    </Routes>
  );
  const allowed = groupsFor(user.role).flatMap((g) => g.items.map((i) => i.to));
  return (
    <Layout>
      <Routes>
        {allowed.map((p) => <Route key={p} path={p} element={PAGES[p]} />)}
        {user.role !== 'SUPER_ADMIN' && <Route path="/receipts/:id" element={<Receipt />} />}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Layout>
  );
}
'@

# ---------- Pages ----------
W 'frontend\src\pages\Receipt.tsx' @'
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { blobUrl } from '../api';
import { Btn, ErrorBanner, PageHeader, Skeleton } from '../ui';

export default function Receipt() {
  const { id } = useParams();
  const nav = useNavigate();
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    let u = '';
    blobUrl(`/payments/${id}/receipt`).then((x) => { u = x; setUrl(x); }).catch((e) => setErr(e.message));
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [id]);
  return (
    <>
      <PageHeader title="Reçu de paiement">
        {url && <a href={url} download={`recu-${id}.pdf`} className="inline-flex h-11 items-center rounded-lg border border-line px-4 text-sm font-semibold text-ink hover:bg-surface2 sm:h-10">Télécharger</a>}
        <Btn variant="secondary" icon="arrowLeft" onClick={() => nav('/payments')}>Retour</Btn>
      </PageHeader>
      <ErrorBanner msg={err} />
      {!url && !err && <Skeleton className="h-96 w-full" />}
      {url && <iframe title="Reçu" src={url} className="h-[75vh] w-full rounded-xl border border-line bg-white" />}
    </>
  );
}
'@

W 'frontend\src\pages\Settings.tsx' @'
import { FormEvent, useEffect, useState } from 'react';
import { api } from '../api';
import { useSchool } from '../school';
import { useToast } from '../toast';
import { Btn, Card, CardTitle, ConfirmDialog, Field, PageHeader, inp } from '../ui';

export default function Settings() {
  const { year, name, setSchool } = useSchool();
  const toast = useToast();
  const [f, setF] = useState({ name: '', currentYear: '' });
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { setF({ name: name ?? '', currentYear: year }); }, [name, year]);
  const [a] = year.split('-').map(Number);
  const next = `${a + 1}-${a + 2}`;

  const save = async () => {
    setBusy(true);
    try {
      const r = await api('/school', { method: 'PATCH', body: f });
      setSchool(r); toast.success('Paramètres enregistrés'); setConfirm(false);
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const submit = (e: FormEvent) => { e.preventDefault(); if (f.currentYear !== year) setConfirm(true); else save(); };

  return (
    <>
      <PageHeader title="Paramètres" count="Établissement et année scolaire" />
      <Card className="max-w-2xl">
        <CardTitle>Établissement</CardTitle>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Nom de l'école" required><input className={inp} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={2} /></Field>
          <Field label="Année scolaire active" required>
            <div className="flex gap-2">
              <input className={inp} value={f.currentYear} onChange={(e) => setF({ ...f, currentYear: e.target.value })} required pattern="\d{4}-\d{4}" title="Format 2026-2027" />
              <Btn variant="secondary" onClick={() => setF({ ...f, currentYear: next })} className="whitespace-nowrap">Passer à {next}</Btn>
            </div>
          </Field>
          <p className="text-sm text-muted">Les nouveaux paiements, reçus, classes, contrôles et bulletins utilisent l'année active. Les données des années précédentes sont conservées.</p>
          <Btn type="submit" loading={busy && !confirm}>Enregistrer</Btn>
        </form>
      </Card>
      <ConfirmDialog open={confirm} loading={busy} confirmLabel="Changer d'année" onCancel={() => setConfirm(false)} onConfirm={save}
        title={`Passer à l'année ${f.currentYear} ?`}
        message="Les nouveaux reçus seront numérotés pour cette année et les soldes seront calculés avec la grille tarifaire de cette année. Pensez à la saisir dans Tarifs." />
    </>
  );
}
'@

W 'frontend\src\pages\Users.tsx' @'
import { FormEvent, useState } from 'react';
import { api } from '../api';
import { useToast } from '../toast';
import { Tabs, copyText, genPassword } from '../ui2';
import { Avatar, Badge, Btn, ConfirmDialog, DataTable, ErrorBanner, Field, Modal, ModalActions, PageHeader, ROLE_LABEL, RowMenu, SearchInput, fmtDate, inp, useApi } from '../ui';

const ROLES = ['TEACHER', 'PARENT', 'STUDENT', 'ACCOUNTANT', 'ADMIN'];
const PLURAL: Record<string, string> = { TEACHER: 'Enseignants', PARENT: 'Parents', STUDENT: 'Élèves', ACCOUNTANT: 'Comptabilité', ADMIN: 'Direction' };
const TONE: Record<string, string> = { ADMIN: 'special', TEACHER: 'info', PARENT: 'brand', STUDENT: 'warn', ACCOUNTANT: 'ok' };
const blank = { role: 'TEACHER', firstName: '', lastName: '', email: '' };

export default function Users() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<any[]>('/users');
  const [tab, setTab] = useState('ALL');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [f, setF] = useState<any>(blank);
  const [busy, setBusy] = useState(false);
  const [creds, setCreds] = useState<any>(null);
  const [reset, setReset] = useState<any>(null);
  const [toggle, setToggle] = useState<any>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  const all = data ?? [];
  const rows = all.filter((u) => (tab === 'ALL' || u.role === tab) && `${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(search.toLowerCase()));
  const tabs = [{ value: 'ALL', label: 'Tous', count: all.length }, ...ROLES.map((r) => ({ value: r, label: PLURAL[r], count: all.filter((u) => u.role === r).length }))];

  const openNew = () => { setEditId(null); setF({ ...blank, role: ROLES.includes(tab) ? tab : 'TEACHER' }); setOpen(true); };
  const openEdit = (u: any) => { setEditId(u.id); setF({ role: u.role, firstName: u.firstName, lastName: u.lastName, email: u.email }); setOpen(true); };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      if (editId) {
        await api(`/users/${editId}`, { method: 'PATCH', body: { firstName: f.firstName, lastName: f.lastName } });
        toast.success('Compte modifié');
      } else {
        const password = genPassword();
        const email = f.email.trim().toLowerCase();
        await api('/users', { body: { ...f, email, password } });
        setCreds({ title: 'Compte créé', email, password });
      }
      setOpen(false); reload();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const doReset = async () => {
    setBusy(true);
    try {
      const password = genPassword();
      await api(`/users/${reset.id}`, { method: 'PATCH', body: { password } });
      setCreds({ title: 'Mot de passe réinitialisé', email: reset.email, password }); setReset(null);
    } catch (err: any) { toast.error(err.message); setReset(null); } finally { setBusy(false); }
  };
  const doToggle = async () => {
    setBusy(true);
    try {
      await api(`/users/${toggle.id}`, { method: 'PATCH', body: { isActive: !toggle.isActive } });
      toast.success(toggle.isActive ? 'Compte désactivé' : 'Compte réactivé'); setToggle(null); reload();
    } catch (err: any) { toast.error(err.message); setToggle(null); } finally { setBusy(false); }
  };
  const copy = () => { copyText(`Identifiant : ${creds.email}\nMot de passe : ${creds.password}`); toast.success('Copié'); };

  const cols = [
    { key: 'n', header: 'Utilisateur', render: (u: any) => (
      <div className="flex items-center gap-3"><Avatar name={`${u.firstName} ${u.lastName}`} />
        <div><div className="font-medium">{u.lastName} {u.firstName}</div><div className="text-xs text-muted">{u.email}</div></div></div>) },
    { key: 'r', header: 'Rôle', render: (u: any) => <Badge tone={TONE[u.role]}>{ROLE_LABEL[u.role]}</Badge> },
    { key: 's', header: 'Statut', render: (u: any) => <Badge tone={u.isActive ? 'ok' : 'neutral'}>{u.isActive ? 'Actif' : 'Désactivé'}</Badge> },
    { key: 'c', header: 'Créé le', render: (u: any) => fmtDate(u.createdAt) },
    { key: 'a', header: <span className="sr-only">Actions</span>, className: 'w-14 text-right', render: (u: any) => (
      <RowMenu items={[
        { label: 'Modifier', icon: 'edit', onClick: () => openEdit(u) },
        { label: 'Nouveau mot de passe', icon: 'key', onClick: () => setReset(u) },
        { label: u.isActive ? 'Désactiver' : 'Réactiver', icon: u.isActive ? 'alert' : 'check', danger: u.isActive, onClick: () => setToggle(u) },
      ]} />) },
  ];

  return (
    <>
      <PageHeader title="Utilisateurs" count={`${all.length} compte(s)`}><Btn icon="plus" onClick={openNew}>Ajouter un compte</Btn></PageHeader>
      <ErrorBanner msg={error} />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <div className="mb-4"><SearchInput value={search} onChange={setSearch} placeholder="Nom ou e-mail" /></div>
      <DataTable cols={cols} rows={rows} loading={loading && !data} />

      <Modal open={open} onClose={() => setOpen(false)} title={editId ? 'Modifier le compte' : 'Ajouter un compte'}
        description={editId ? undefined : 'Un mot de passe est généré automatiquement et affiché une seule fois.'}>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Rôle" required><select className={inp} value={f.role} onChange={set('role')} disabled={!!editId}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></Field>
          <Field label="E-mail" required><input className={inp} type="email" value={f.email} onChange={set('email')} required disabled={!!editId} /></Field>
          <Field label="Prénom" required><input className={inp} value={f.firstName} onChange={set('firstName')} required /></Field>
          <Field label="Nom" required><input className={inp} value={f.lastName} onChange={set('lastName')} required /></Field>
          <div className="sm:col-span-2"><ModalActions><Btn variant="secondary" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" loading={busy}>{editId ? 'Enregistrer' : 'Créer le compte'}</Btn></ModalActions></div>
        </form>
      </Modal>

      <Modal open={!!creds} onClose={() => setCreds(null)} title={creds?.title ?? ''} description="Notez ce mot de passe maintenant : il ne sera plus jamais affiché.">
        {creds && (
          <>
            <dl className="space-y-3 rounded-lg bg-surface2 p-4 text-sm">
              <div><dt className="text-xs text-muted">Identifiant</dt><dd className="font-medium text-ink">{creds.email}</dd></div>
              <div><dt className="text-xs text-muted">Mot de passe</dt><dd className="select-all font-mono text-base font-semibold text-ink">{creds.password}</dd></div>
            </dl>
            <ModalActions><Btn variant="secondary" icon="copy" onClick={copy}>Copier</Btn><Btn onClick={() => setCreds(null)}>J'ai noté le mot de passe</Btn></ModalActions>
          </>
        )}
      </Modal>
      <ConfirmDialog open={!!reset} loading={busy} confirmLabel="Générer" onCancel={() => setReset(null)} onConfirm={doReset}
        title="Générer un nouveau mot de passe ?" message={`L'ancien mot de passe de ${reset?.firstName ?? ''} ${reset?.lastName ?? ''} ne fonctionnera plus.`} />
      <ConfirmDialog open={!!toggle} loading={busy} confirmLabel={toggle?.isActive ? 'Désactiver' : 'Réactiver'} onCancel={() => setToggle(null)} onConfirm={doToggle}
        title={toggle?.isActive ? 'Désactiver ce compte ?' : 'Réactiver ce compte ?'}
        message={toggle?.isActive ? "La personne ne pourra plus se connecter. Son historique est conservé." : 'La personne pourra de nouveau se connecter.'} />
    </>
  );
}
'@

W 'frontend\src\pages\Subjects.tsx' @'
import { FormEvent, useState } from 'react';
import { api } from '../api';
import { useToast } from '../toast';
import { Badge, Btn, ConfirmDialog, DataTable, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, inp, useApi } from '../ui';

const blank = { name: '', coefficient: 1, level: '' };

export default function Subjects() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<any[]>('/subjects');
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [f, setF] = useState<any>(blank);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<any>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    const body = { name: f.name, level: f.level, coefficient: Number(f.coefficient) };
    try {
      if (editId) await api(`/subjects/${editId}`, { method: 'PATCH', body }); else await api('/subjects', { body });
      toast.success(editId ? 'Matière modifiée' : 'Matière créée'); setOpen(false); reload();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api(`/subjects/${del.id}`, { method: 'DELETE' }); toast.success('Matière supprimée'); setDel(null); reload(); }
    catch (err: any) { toast.error(err.message); setDel(null); } finally { setBusy(false); }
  };

  const cols = [
    { key: 'n', header: 'Matière', render: (s: any) => <span className="font-medium">{s.name}</span> },
    { key: 'l', header: 'Niveau', render: (s: any) => <Badge tone="info">{s.level}</Badge> },
    { key: 'c', header: 'Coefficient', render: (s: any) => s.coefficient },
    { key: 'a', header: <span className="sr-only">Actions</span>, className: 'w-14 text-right', render: (s: any) => (
      <RowMenu items={[
        { label: 'Modifier', icon: 'edit', onClick: () => { setEditId(s.id); setF({ name: s.name, coefficient: s.coefficient, level: s.level }); setOpen(true); } },
        { label: 'Supprimer', icon: 'trash', danger: true, onClick: () => setDel(s) },
      ]} />) },
  ];

  return (
    <>
      <PageHeader title="Matières" count={`${data?.length ?? 0} matière(s)`}><Btn icon="plus" onClick={() => { setEditId(null); setF(blank); setOpen(true); }}>Ajouter une matière</Btn></PageHeader>
      <ErrorBanner msg={error} />
      <DataTable cols={cols} rows={data} loading={loading && !data} />
      <Modal open={open} onClose={() => setOpen(false)} title={editId ? 'Modifier la matière' : 'Ajouter une matière'}>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Nom" required><input className={inp} value={f.name} onChange={set('name')} required /></Field>
          <Field label="Niveau concerné (CP, CE1...)" required><input className={inp} value={f.level} onChange={set('level')} required /></Field>
          <Field label="Coefficient" required><input className={inp} type="number" step="0.5" min="0.1" value={f.coefficient} onChange={set('coefficient')} required /></Field>
          <ModalActions><Btn variant="secondary" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" loading={busy}>Enregistrer</Btn></ModalActions>
        </form>
      </Modal>
      <ConfirmDialog open={!!del} loading={busy} confirmLabel="Supprimer" onCancel={() => setDel(null)} onConfirm={remove}
        title="Supprimer cette matière ?" message="La suppression est refusée si des contrôles utilisent cette matière." />
    </>
  );
}
'@

W 'frontend\src\pages\Fees.tsx' @'
import { FormEvent, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useSchool } from '../school';
import { useToast } from '../toast';
import { Badge, Btn, ConfirmDialog, DataTable, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, fmtMoney, inp, useApi, useDebounced } from '../ui';

const blank = { schoolYear: '', level: '', label: '', amount: '' };

export default function Fees() {
  const { user } = useAuth();
  const { year } = useSchool();
  const toast = useToast();
  const admin = user.role === 'ADMIN';
  const [ySel, setYSel] = useState('');
  const y = ySel || year;
  const yd = useDebounced(y);
  const { data, error, loading, reload } = useApi<any[]>(`/fees?year=${encodeURIComponent(yd)}`);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [f, setF] = useState<any>(blank);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<any>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    const body = { schoolYear: f.schoolYear, level: f.level, label: f.label, amount: Number(f.amount) };
    try {
      if (editId) await api(`/fees/${editId}`, { method: 'PATCH', body }); else await api('/fees', { body });
      toast.success(editId ? 'Tarif modifié' : 'Tarif ajouté'); setOpen(false); reload();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api(`/fees/${del.id}`, { method: 'DELETE' }); toast.success('Tarif supprimé'); setDel(null); reload(); }
    catch (err: any) { toast.error(err.message); setDel(null); } finally { setBusy(false); }
  };

  const cols = [
    { key: 'l', header: 'Niveau', render: (r: any) => <Badge tone="info">{r.level}</Badge> },
    { key: 'b', header: 'Libellé', render: (r: any) => <span className="font-medium">{r.label}</span> },
    { key: 'm', header: 'Montant', render: (r: any) => <span className="font-semibold">{fmtMoney(r.amount)}</span> },
    { key: 'a', header: <span className="sr-only">Actions</span>, className: 'w-14 text-right', render: (r: any) => (
      <RowMenu items={[
        { label: 'Modifier', icon: 'edit', onClick: () => { setEditId(r.id); setF({ schoolYear: r.schoolYear, level: r.level, label: r.label, amount: String(r.amount) }); setOpen(true); } },
        ...(admin ? [{ label: 'Supprimer', icon: 'trash', danger: true, onClick: () => setDel(r) }] : []),
      ]} />) },
  ];

  return (
    <>
      <PageHeader title="Grille tarifaire" count={`${data?.length ?? 0} ligne(s) pour ${yd}`}>
        <Btn icon="plus" onClick={() => { setEditId(null); setF({ ...blank, schoolYear: y }); setOpen(true); }}>Ajouter un tarif</Btn>
      </PageHeader>
      <ErrorBanner msg={error} />
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div className="w-40"><Field label="Année scolaire"><input className={inp} value={y} onChange={(e) => setYSel(e.target.value)} /></Field></div>
        <p className="max-w-xl pb-2 text-sm text-muted">Le solde d'un élève = total des tarifs de son niveau pour l'année − ses paiements.</p>
      </div>
      <DataTable cols={cols} rows={data} loading={loading && !data} />
      <Modal open={open} onClose={() => setOpen(false)} title={editId ? 'Modifier le tarif' : 'Ajouter un tarif'}>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Année scolaire" required><input className={inp} value={f.schoolYear} onChange={set('schoolYear')} required pattern="\d{4}-\d{4}" title="Format 2026-2027" /></Field>
          <Field label="Niveau (CP, CE1...)" required><input className={inp} value={f.level} onChange={set('level')} required /></Field>
          <Field label="Libellé (Inscription, Scolarité T1...)" required><input className={inp} value={f.label} onChange={set('label')} required /></Field>
          <Field label="Montant (DT)" required><input className={inp} type="number" step="0.01" min="0.01" value={f.amount} onChange={set('amount')} required /></Field>
          <div className="sm:col-span-2"><ModalActions><Btn variant="secondary" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" loading={busy}>Enregistrer</Btn></ModalActions></div>
        </form>
      </Modal>
      <ConfirmDialog open={!!del} loading={busy} confirmLabel="Supprimer" onCancel={() => setDel(null)} onConfirm={remove}
        title="Supprimer ce tarif ?" message="Les soldes des élèves de ce niveau seront recalculés." />
    </>
  );
}
'@

W 'frontend\src\pages\Students.tsx' @'
import { FormEvent, useState } from 'react';
import { api, openPdf } from '../api';
import { useAuth } from '../auth';
import { useSchool } from '../school';
import { useToast } from '../toast';
import { CheckList, FieldGroup, ta } from '../ui2';
import { Avatar, Badge, Btn, ConfirmDialog, DataTable, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, SearchInput, inp, useApi, useDebounced } from '../ui';

const blank = { matricule: '', firstName: '', lastName: '', birthDate: '', gender: '', medicalNotes: '', entryYear: '', classId: '', userId: '', parentIds: [] as string[] };

export default function Students() {
  const { user } = useAuth();
  const { year } = useSchool();
  const toast = useToast();
  const admin = user.role === 'ADMIN';
  const staff = !['PARENT', 'STUDENT'].includes(user.role);
  const [search, setSearch] = useState('');
  const [classId, setClassId] = useState('');
  const q = useDebounced(search);
  const { data, error, loading, reload } = useApi<any[]>(`/students?search=${encodeURIComponent(q)}${classId ? `&classId=${classId}` : ''}`);
  const classes = useApi<any[]>(staff ? '/classes' : null);
  const [open, setOpen] = useState(false);
  const parents = useApi<any[]>(open && admin ? '/users?role=PARENT' : null);
  const pupils = useApi<any[]>(open && admin ? '/users?role=STUDENT' : null);
  const [editId, setEditId] = useState<string | null>(null);
  const [f, setF] = useState<any>(blank);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<any>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  const openNew = () => { setEditId(null); setF({ ...blank, entryYear: year }); setOpen(true); };
  const openEdit = async (s: any) => {
    try {
      const full = await api(`/students/${s.id}`);
      setEditId(s.id);
      setF({
        matricule: full.matricule, firstName: full.firstName, lastName: full.lastName, birthDate: full.birthDate.slice(0, 10),
        gender: full.gender ?? '', medicalNotes: full.medicalNotes ?? '', entryYear: full.entryYear, classId: full.classId ?? '',
        userId: full.userId ?? '', parentIds: full.parents.map((p: any) => p.parentId),
      });
      setOpen(true);
    } catch (e: any) { toast.error(e.message); }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    const body = { ...f, gender: f.gender || null, medicalNotes: f.medicalNotes || null, classId: f.classId || null, userId: f.userId || null };
    try {
      if (editId) await api(`/students/${editId}`, { method: 'PATCH', body }); else await api('/students', { body });
      toast.success(editId ? 'Dossier modifié' : 'Élève ajouté'); setOpen(false); reload();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api(`/students/${del.id}`, { method: 'DELETE' }); toast.success('Élève supprimé'); setDel(null); reload(); }
    catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };

  const cols = [
    { key: 'n', header: 'Élève', render: (s: any) => (
      <div className="flex items-center gap-3"><Avatar name={`${s.firstName} ${s.lastName}`} />
        <div><div className="font-medium">{s.lastName} {s.firstName}</div><div className="text-xs text-muted">{s.matricule}</div></div></div>) },
    { key: 'c', header: 'Classe', render: (s: any) => s.class ? <Badge tone="info">{s.class.level} {s.class.section}</Badge> : <span className="text-muted">Non affecté</span> },
    { key: 'y', header: "Année d'entrée", render: (s: any) => s.entryYear },
    { key: 'a', header: <span className="sr-only">Actions</span>, className: 'w-14 text-right', render: (s: any) => (
      <RowMenu items={[
        ...(admin ? [{ label: 'Modifier', icon: 'edit', onClick: () => openEdit(s) }] : []),
        ...[1, 2, 3].map((t) => ({ label: `Bulletin T${t} (PDF)`, icon: 'file', onClick: () => openPdf(`/students/${s.id}/bulletin.pdf?term=${t}&year=${year}`).catch((e) => toast.error(e.message)) })),
        ...(admin ? [{ label: 'Supprimer', icon: 'trash', danger: true, onClick: () => setDel(s) }] : []),
      ]} />) },
  ];

  return (
    <>
      <PageHeader title={user.role === 'PARENT' ? 'Mes enfants' : user.role === 'STUDENT' ? 'Mon profil' : 'Élèves'} count={`${data?.length ?? 0} élève(s)`}>
        {admin && <Btn icon="plus" onClick={openNew}>Ajouter un élève</Btn>}
      </PageHeader>
      <ErrorBanner msg={error} />
      {staff && (
        <div className="mb-4 flex flex-wrap gap-3">
          <SearchInput value={search} onChange={setSearch} placeholder="Nom ou matricule" />
          <select className={`${inp} sm:w-48`} value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Filtrer par classe">
            <option value="">Toutes les classes</option>
            {classes.data?.map((c) => <option key={c.id} value={c.id}>{c.level} {c.section}</option>)}
          </select>
        </div>
      )}
      <DataTable cols={cols} rows={data} loading={loading && !data} />

      <Modal open={open} onClose={() => setOpen(false)} wide title={editId ? "Modifier l'élève" : 'Ajouter un élève'} description="Les champs marqués * sont obligatoires.">
        <form onSubmit={submit}>
          <h3 className="mb-3 text-sm font-semibold text-ink">Informations personnelles</h3>
          <div className="mb-6 grid gap-4 sm:grid-cols-2">
            <Field label="Prénom" required><input className={inp} value={f.firstName} onChange={set('firstName')} required /></Field>
            <Field label="Nom" required><input className={inp} value={f.lastName} onChange={set('lastName')} required /></Field>
            <Field label="Date de naissance" required><input className={inp} type="date" value={f.birthDate} onChange={set('birthDate')} required /></Field>
            <Field label="Genre"><select className={inp} value={f.gender} onChange={set('gender')}><option value="">Non précisé</option><option value="M">Garçon</option><option value="F">Fille</option></select></Field>
            <div className="sm:col-span-2"><Field label="Notes médicales (allergies, traitements...)"><textarea className={ta} value={f.medicalNotes} onChange={set('medicalNotes')} /></Field></div>
          </div>
          <h3 className="mb-3 text-sm font-semibold text-ink">Informations scolaires</h3>
          <div className="mb-6 grid gap-4 sm:grid-cols-2">
            <Field label="Matricule" required><input className={inp} value={f.matricule} onChange={set('matricule')} required /></Field>
            <Field label="Année d'entrée" required><input className={inp} value={f.entryYear} onChange={set('entryYear')} required /></Field>
            <Field label="Classe"><select className={inp} value={f.classId} onChange={set('classId')}><option value="">Sans classe</option>
              {classes.data?.map((c) => <option key={c.id} value={c.id}>{c.level} {c.section} ({c.schoolYear})</option>)}</select></Field>
            <Field label="Compte de connexion de l'élève"><select className={inp} value={f.userId} onChange={set('userId')}><option value="">Aucun</option>
              {pupils.data?.filter((p) => p.isActive).map((p) => <option key={p.id} value={p.id}>{p.lastName} {p.firstName} ({p.email})</option>)}</select></Field>
          </div>
          <h3 className="mb-3 text-sm font-semibold text-ink">Parents et responsables</h3>
          <FieldGroup label="Comptes parents liés">
            <CheckList items={(parents.data ?? []).filter((p) => p.isActive).map((p) => ({ id: p.id, label: `${p.lastName} ${p.firstName}`, sub: p.email }))}
              value={f.parentIds} onChange={(v: string[]) => setF({ ...f, parentIds: v })} empty={parents.loading ? 'Chargement...' : 'Aucun parent : créez-en dans Utilisateurs.'} />
          </FieldGroup>
          <ModalActions><Btn variant="secondary" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" loading={busy}>Enregistrer</Btn></ModalActions>
        </form>
      </Modal>
      <ConfirmDialog open={!!del} title="Supprimer cet élève ?" loading={busy} confirmLabel="Supprimer" onCancel={() => setDel(null)} onConfirm={remove}
        message={`${del?.firstName ?? ''} ${del?.lastName ?? ''} sera retiré des listes. Son historique (notes, paiements) est conservé.`} />
    </>
  );
}
'@

W 'frontend\src\pages\Classes.tsx' @'
import { FormEvent, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useSchool } from '../school';
import { useToast } from '../toast';
import { Badge, Btn, ConfirmDialog, DataTable, EmptyState, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, Skeleton, inp, useApi } from '../ui';
import { Icon } from '../icons';

const blank = { level: '', section: '', capacity: 25, schoolYear: '', titularId: '' };

export default function Classes() {
  const { user } = useAuth();
  const { year } = useSchool();
  const toast = useToast();
  const admin = user.role === 'ADMIN';
  const { data, error, loading, reload } = useApi<any[]>('/classes');
  const teachers = useApi<any[]>(admin ? '/users?role=TEACHER' : null);
  const subjects = useApi<any[]>(admin ? '/subjects' : null);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [f, setF] = useState<any>(blank);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<any>(null);
  const [asg, setAsg] = useState<any>(null);
  const assignments = useApi<any[]>(asg ? `/classes/${asg.id}/assignments` : null);
  const [af, setAf] = useState({ teacherId: '', subjectId: '' });
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  const activeTeachers = (teachers.data ?? []).filter((t) => t.isActive);
  const sameLevel = (subjects.data ?? []).filter((s) => s.level === asg?.level);
  const subjectOpts = sameLevel.length ? sameLevel : subjects.data ?? [];

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    const body = { level: f.level, section: f.section, schoolYear: f.schoolYear, capacity: Number(f.capacity), titularId: f.titularId || null };
    try {
      if (editId) await api(`/classes/${editId}`, { method: 'PATCH', body }); else await api('/classes', { body });
      toast.success(editId ? 'Classe modifiée' : 'Classe créée'); setOpen(false); reload();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api(`/classes/${del.id}`, { method: 'DELETE' }); toast.success('Classe supprimée'); setDel(null); reload(); }
    catch (err: any) { toast.error(err.message); setDel(null); } finally { setBusy(false); }
  };
  const addAsg = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await api(`/classes/${asg.id}/assignments`, { body: af }); toast.success('Affectation ajoutée'); setAf({ teacherId: '', subjectId: '' }); assignments.reload(); }
    catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const delAsg = async (id: string) => {
    try { await api(`/assignments/${id}`, { method: 'DELETE' }); assignments.reload(); } catch (err: any) { toast.error(err.message); }
  };

  const cols = [
    { key: 'n', header: 'Classe', render: (c: any) => <span className="font-medium">{c.level} {c.section}</span> },
    { key: 'y', header: 'Année', render: (c: any) => c.schoolYear },
    ...(admin ? [{ key: 't', header: 'Titulaire', render: (c: any) => {
      const t = teachers.data?.find((x) => x.id === c.titularId);
      return t ? `${t.firstName} ${t.lastName}` : <span className="text-muted">Non défini</span>;
    } }] : []),
    { key: 'e', header: 'Effectif', render: (c: any) => {
      const full = c._count.students >= c.capacity;
      return (<div className="flex items-center gap-3"><span>{c._count.students} / {c.capacity}</span>{full && <Badge tone="danger">Pleine</Badge>}</div>);
    } },
    ...(admin ? [{ key: 'a', header: <span className="sr-only">Actions</span>, className: 'w-14 text-right', render: (c: any) => (
      <RowMenu items={[
        { label: 'Modifier', icon: 'edit', onClick: () => { setEditId(c.id); setF({ level: c.level, section: c.section, capacity: c.capacity, schoolYear: c.schoolYear, titularId: c.titularId ?? '' }); setOpen(true); } },
        { label: 'Enseignants et matières', icon: 'users', onClick: () => setAsg(c) },
        { label: 'Supprimer', icon: 'trash', danger: true, onClick: () => setDel(c) },
      ]} />) }] : []),
  ];

  return (
    <>
      <PageHeader title="Classes" count={`${data?.length ?? 0} classe(s)`}>
        {admin && <Btn icon="plus" onClick={() => { setEditId(null); setF({ ...blank, schoolYear: year }); setOpen(true); }}>Ajouter une classe</Btn>}
      </PageHeader>
      <ErrorBanner msg={error} />
      <DataTable cols={cols} rows={data} loading={loading && !data} />

      <Modal open={open} onClose={() => setOpen(false)} title={editId ? 'Modifier la classe' : 'Ajouter une classe'}>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Niveau (CP, CE1...)" required><input className={inp} value={f.level} onChange={set('level')} required /></Field>
          <Field label="Section (A, B...)" required><input className={inp} value={f.section} onChange={set('section')} required /></Field>
          <Field label="Capacité maximale" required><input className={inp} type="number" min={1} value={f.capacity} onChange={set('capacity')} required /></Field>
          <Field label="Année scolaire" required><input className={inp} value={f.schoolYear} onChange={set('schoolYear')} required /></Field>
          <div className="sm:col-span-2"><Field label="Enseignant titulaire"><select className={inp} value={f.titularId} onChange={set('titularId')}><option value="">Aucun</option>
            {activeTeachers.map((t) => <option key={t.id} value={t.id}>{t.lastName} {t.firstName}</option>)}</select></Field></div>
          <div className="sm:col-span-2"><ModalActions><Btn variant="secondary" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" loading={busy}>Enregistrer</Btn></ModalActions></div>
        </form>
      </Modal>

      <Modal open={!!asg} onClose={() => setAsg(null)} wide title={asg ? `Classe ${asg.level} ${asg.section}` : ''} description="Un enseignant ne peut saisir des notes que dans les matières et classes qui lui sont affectées.">
        {asg && (
          <>
            {assignments.loading && !assignments.data && <Skeleton className="h-10" />}
            {assignments.data?.length === 0 && <EmptyState icon="users" title="Aucune affectation" text="Ajoutez un enseignant et une matière ci-dessous." />}
            <ul className="mb-6 divide-y divide-line">
              {assignments.data?.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="text-ink">{a.teacher.firstName} {a.teacher.lastName} <span className="text-muted">· {a.subject.name}</span></span>
                  <button onClick={() => delAsg(a.id)} aria-label="Retirer l'affectation" className="grid h-9 w-9 place-items-center rounded-lg text-danger hover:bg-surface2"><Icon name="trash" size={16} /></button>
                </li>
              ))}
            </ul>
            <form onSubmit={addAsg} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <Field label="Enseignant" required><select className={inp} value={af.teacherId} onChange={(e) => setAf({ ...af, teacherId: e.target.value })} required><option value="">Choisir</option>
                {activeTeachers.map((t) => <option key={t.id} value={t.id}>{t.lastName} {t.firstName}</option>)}</select></Field>
              <Field label="Matière" required><select className={inp} value={af.subjectId} onChange={(e) => setAf({ ...af, subjectId: e.target.value })} required><option value="">Choisir</option>
                {subjectOpts.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.level})</option>)}</select></Field>
              <Btn type="submit" icon="plus" loading={busy}>Affecter</Btn>
            </form>
          </>
        )}
      </Modal>
      <ConfirmDialog open={!!del} title="Supprimer cette classe ?" loading={busy} confirmLabel="Supprimer" onCancel={() => setDel(null)} onConfirm={remove}
        message="La suppression est refusée si des élèves y sont encore affectés." />
    </>
  );
}
'@

W 'frontend\src\pages\Grades.tsx' @'
import { FormEvent, useState } from 'react';
import { api } from '../api';
import { useSchool } from '../school';
import { useToast } from '../toast';
import { Badge, Btn, ConfirmDialog, DataTable, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, fmtDate, inp, useApi } from '../ui';

const blank = { classId: '', subjectId: '', title: '', date: '', term: 1, maxScore: 20 };

export default function Grades() {
  const toast = useToast();
  const { year } = useSchool();
  const [filter, setFilter] = useState('');
  const evals = useApi<any[]>(`/evaluations${filter ? `?classId=${filter}` : ''}`);
  const classes = useApi<any[]>('/classes');
  const subjects = useApi<any[]>('/subjects');
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [f, setF] = useState<any>(blank);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<any>(null);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [del, setDel] = useState<any>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const lvl = classes.data?.find((c) => c.id === f.classId)?.level;
  const subs = subjects.data?.filter((s) => !lvl || s.level === lvl) ?? [];

  const openEdit = (e: any) => {
    setEditId(e.id);
    setF({ classId: e.classId, subjectId: e.subjectId, title: e.title, date: e.date.slice(0, 10), term: e.term, maxScore: e.maxScore });
    setOpen(true);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      if (editId) await api(`/evaluations/${editId}`, { method: 'PATCH', body: { title: f.title, date: f.date, term: Number(f.term), maxScore: Number(f.maxScore) } });
      else await api('/evaluations', { body: { ...f, term: Number(f.term), maxScore: Number(f.maxScore) || 20, schoolYear: year } });
      toast.success(editId ? 'Contrôle modifié' : 'Contrôle créé'); setOpen(false); evals.reload();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const openGrades = async (id: string) => {
    try {
      const r = await api(`/evaluations/${id}/grades`);
      setSel(r); setScores(Object.fromEntries(r.rows.map((x: any) => [x.studentId, x.score ?? ''])));
    } catch (err: any) { toast.error(err.message); }
  };
  const save = async () => {
    const grades = Object.entries(scores).filter(([, v]) => v !== '').map(([studentId, v]) => ({ studentId, score: Number(v) }));
    if (!grades.length) return toast.error('Saisissez au moins une note');
    setBusy(true);
    try { await api(`/evaluations/${sel.evaluation.id}/grades`, { method: 'PUT', body: { grades } }); toast.success('Notes enregistrées'); setSel(null); }
    catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api(`/evaluations/${del.id}`, { method: 'DELETE' }); toast.success('Contrôle supprimé'); setDel(null); evals.reload(); }
    catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };

  const cols = [
    { key: 't', header: 'Contrôle', render: (e: any) => <div><div className="font-medium">{e.title}</div><div className="text-xs text-muted">{e.subject.name}</div></div> },
    { key: 'c', header: 'Classe', render: (e: any) => `${e.class.level} ${e.class.section}` },
    { key: 'tr', header: 'Trimestre', render: (e: any) => <Badge tone="special">Trimestre {e.term}</Badge> },
    { key: 'd', header: 'Date', render: (e: any) => fmtDate(e.date) },
    { key: 'b', header: 'Barème', render: (e: any) => `/ ${e.maxScore}` },
    { key: 'a', header: <span className="sr-only">Actions</span>, className: 'text-right whitespace-nowrap', render: (e: any) => (
      <div className="flex items-center justify-end gap-1">
        <Btn variant="secondary" onClick={() => openGrades(e.id)}>Saisir les notes</Btn>
        <RowMenu items={[{ label: 'Modifier', icon: 'edit', onClick: () => openEdit(e) }, { label: 'Supprimer', icon: 'trash', danger: true, onClick: () => setDel(e) }]} />
      </div>) },
  ];

  return (
    <>
      <PageHeader title="Notes et évaluations" count={`${evals.data?.length ?? 0} contrôle(s)`}>
        <Btn icon="plus" onClick={() => { setEditId(null); setF(blank); setOpen(true); }}>Nouveau contrôle</Btn>
      </PageHeader>
      <ErrorBanner msg={evals.error} />
      <div className="mb-4">
        <select className={`${inp} sm:w-56`} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filtrer par classe">
          <option value="">Toutes les classes</option>
          {classes.data?.map((c) => <option key={c.id} value={c.id}>{c.level} {c.section}</option>)}
        </select>
      </div>
      <DataTable cols={cols} rows={evals.data} loading={evals.loading && !evals.data} />

      <Modal open={open} onClose={() => setOpen(false)} title={editId ? 'Modifier le contrôle' : 'Nouveau contrôle'} description={editId ? 'La classe et la matière ne peuvent pas être modifiées.' : undefined}>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          {!editId && <Field label="Classe" required><select className={inp} value={f.classId} onChange={(e) => setF({ ...f, classId: e.target.value, subjectId: '' })} required><option value="">Choisir</option>{classes.data?.map((c) => <option key={c.id} value={c.id}>{c.level} {c.section}</option>)}</select></Field>}
          {!editId && <Field label="Matière" required><select className={inp} value={f.subjectId} onChange={set('subjectId')} required><option value="">Choisir</option>{subs.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.level})</option>)}</select></Field>}
          <Field label="Titre" required><input className={inp} value={f.title} onChange={set('title')} required /></Field>
          <Field label="Date" required><input className={inp} type="date" value={f.date} onChange={set('date')} required /></Field>
          <Field label="Trimestre"><select className={inp} value={f.term} onChange={set('term')}><option value={1}>Trimestre 1</option><option value={2}>Trimestre 2</option><option value={3}>Trimestre 3</option></select></Field>
          <Field label="Barème (sur)" required><input className={inp} type="number" min="1" step="0.5" value={f.maxScore} onChange={set('maxScore')} required /></Field>
          <div className="sm:col-span-2"><ModalActions><Btn variant="secondary" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" loading={busy}>{editId ? 'Enregistrer' : 'Créer'}</Btn></ModalActions></div>
        </form>
      </Modal>

      <Modal open={!!sel} onClose={() => setSel(null)} title={sel ? sel.evaluation.title : ''} description={sel ? `Notes sur ${sel.evaluation.maxScore}` : ''}>
        {sel && (
          <>
            <ul className="divide-y divide-line">
              {sel.rows.map((r: any) => (
                <li key={r.studentId} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-sm text-ink">{r.lastName} {r.firstName}</span>
                  <input className={`${inp} w-24`} type="number" step="0.25" min="0" max={sel.evaluation.maxScore} aria-label={`Note de ${r.firstName} ${r.lastName}`}
                    value={scores[r.studentId] ?? ''} onChange={(e) => setScores({ ...scores, [r.studentId]: e.target.value })} />
                </li>
              ))}
            </ul>
            {sel.rows.length === 0 && <p className="text-sm text-muted">Aucun élève dans cette classe.</p>}
            <ModalActions><Btn variant="secondary" onClick={() => setSel(null)}>Fermer</Btn><Btn onClick={save} loading={busy}>Enregistrer</Btn></ModalActions>
          </>
        )}
      </Modal>
      <ConfirmDialog open={!!del} title="Supprimer ce contrôle ?" loading={busy} confirmLabel="Supprimer" onCancel={() => setDel(null)} onConfirm={remove}
        message="Les notes saisies pour ce contrôle seront aussi supprimées." />
    </>
  );
}
'@

W 'frontend\src\pages\Payments.tsx' @'
import { FormEvent, useState } from 'react';
import { api, openPdf } from '../api';
import { useAuth } from '../auth';
import { useSchool } from '../school';
import { useToast } from '../toast';
import { Tabs } from '../ui2';
import { Avatar, Badge, Btn, ConfirmDialog, DataTable, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, StatCard, fmtDate, fmtMoney, inp, useApi } from '../ui';

const METHODS: Record<string, string> = { CASH: 'Espèces', TRANSFER: 'Virement', MOBILE_MONEY: 'Mobile money' };
const statusOf = (r: any): [string, string] =>
  r.due === 0 ? ['neutral', 'Aucun tarif'] : r.remaining <= 0 ? ['ok', 'Soldé'] : r.paid > 0 ? ['warn', 'Partiel'] : ['danger', 'Impayé'];

export default function Payments() {
  const { user } = useAuth();
  const { year } = useSchool();
  const toast = useToast();
  const canPay = user.role === 'ADMIN' || user.role === 'ACCOUNTANT';
  const [tab, setTab] = useState('receipts');
  const [only, setOnly] = useState('due');
  const { data, error, loading, reload } = useApi<any[]>('/payments');
  const students = useApi<any[]>(canPay ? '/students' : null);
  const bal = useApi<any>(canPay ? '/school/balances' : null);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [f, setF] = useState<any>({ studentId: '', amount: '', method: 'CASH', note: '' });
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<any>(null);
  const [remind, setRemind] = useState<any>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  const total = data?.reduce((a, p) => a + Number(p.amount), 0) ?? 0;
  const balRows: any[] = bal.data?.rows ?? [];
  const dueRows = balRows.filter((r) => r.remaining > 0);
  const totalDue = dueRows.reduce((a, r) => a + r.remaining, 0);
  const shown = only === 'due' ? dueRows : balRows;
  const refresh = () => { reload(); bal.reload(); };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      if (editId) {
        await api(`/payments/${editId}`, { method: 'PATCH', body: { amount: Number(f.amount), method: f.method, note: f.note || undefined } });
        toast.success('Paiement modifié');
      } else {
        const r = await api('/payments', { body: { studentId: f.studentId, amount: Number(f.amount), method: f.method, note: f.note || undefined } });
        toast.success(`Paiement enregistré. Solde restant : ${fmtMoney(r.balance.remaining)}`);
      }
      setOpen(false); refresh();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api(`/payments/${del.id}`, { method: 'DELETE' }); toast.success('Paiement supprimé'); setDel(null); refresh(); }
    catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const doRemind = async () => {
    setBusy(true);
    try {
      const s = await api(`/students/${remind.studentId}`);
      const ids = s.parents.map((p: any) => p.parentId);
      if (!ids.length) throw new Error("Aucun parent n'est lié à cet élève");
      await api('/messages', { body: {
        recipientIds: ids, subject: 'Rappel de paiement', draft: false,
        body: `Bonjour,\nLe solde de scolarité de ${remind.firstName} ${remind.lastName} pour l'année ${bal.data.year} est de ${fmtMoney(remind.remaining)}.\nMerci de régulariser la situation auprès de l'administration.`,
      } });
      toast.success('Rappel envoyé au(x) parent(s)');
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); setRemind(null); }
  };

  const cols = [
    { key: 'r', header: 'Reçu', render: (p: any) => <span className="font-medium">{p.receiptNumber}</span> },
    { key: 's', header: 'Élève', render: (p: any) => <div className="flex items-center gap-3"><Avatar name={`${p.student.firstName} ${p.student.lastName}`} size={32} />{p.student.lastName} {p.student.firstName}</div> },
    { key: 'm', header: 'Montant', render: (p: any) => <span className="font-semibold">{fmtMoney(p.amount)}</span> },
    { key: 'mo', header: 'Mode', render: (p: any) => <Badge tone="info">{METHODS[p.method]}</Badge> },
    { key: 'd', header: 'Date', render: (p: any) => fmtDate(p.paidAt) },
    { key: 'a', header: <span className="sr-only">Actions</span>, className: 'w-14 text-right', render: (p: any) => (
      <RowMenu items={[
        { label: 'Reçu PDF', icon: 'file', onClick: () => openPdf(`/payments/${p.id}/receipt`).catch((e) => toast.error(e.message)) },
        ...(canPay ? [{ label: 'Modifier', icon: 'edit', onClick: () => { setEditId(p.id); setF({ studentId: p.studentId, amount: String(p.amount), method: p.method, note: p.note ?? '' }); setOpen(true); } }] : []),
        ...(user.role === 'ADMIN' ? [{ label: 'Supprimer', icon: 'trash', danger: true, onClick: () => setDel(p) }] : []),
      ]} />) },
  ];
  const balCols = [
    { key: 's', header: 'Élève', render: (r: any) => <div className="flex items-center gap-3"><Avatar name={`${r.firstName} ${r.lastName}`} size={32} /><div><div className="font-medium">{r.lastName} {r.firstName}</div><div className="text-xs text-muted">{r.className ?? 'Sans classe'}</div></div></div> },
    { key: 'd', header: 'Dû', render: (r: any) => fmtMoney(r.due) },
    { key: 'p', header: 'Payé', render: (r: any) => fmtMoney(r.paid) },
    { key: 'r', header: 'Reste', render: (r: any) => <span className="font-semibold">{fmtMoney(Math.max(0, r.remaining))}</span> },
    { key: 't', header: 'Statut', render: (r: any) => { const [t, l] = statusOf(r); return <Badge tone={t}>{l}</Badge>; } },
    { key: 'a', header: <span className="sr-only">Actions</span>, className: 'w-14 text-right', render: (r: any) => (
      <RowMenu items={[
        ...(r.remaining > 0 ? [{ label: 'Envoyer un rappel', icon: 'send', onClick: () => setRemind(r) }] : []),
        { label: 'Enregistrer un paiement', icon: 'wallet', onClick: () => { setEditId(null); setF({ studentId: r.studentId, amount: '', method: 'CASH', note: '' }); setOpen(true); } },
      ]} />) },
  ];

  return (
    <>
      <PageHeader title="Paiements" count={`${data?.length ?? 0} reçu(s)`}>
        {canPay && <Btn icon="plus" onClick={() => { setEditId(null); setF({ studentId: '', amount: '', method: 'CASH', note: '' }); setOpen(true); }}>Enregistrer un paiement</Btn>}
      </PageHeader>
      <ErrorBanner msg={error || bal.error} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total encaissé" value={fmtMoney(total)} icon="wallet" tone="ok" loading={loading && !data} />
        {canPay && <StatCard label="Reste à encaisser" value={fmtMoney(totalDue)} icon="alert" tone={totalDue > 0 ? 'warn' : 'ok'} hint={`Année ${bal.data?.year ?? year}`} loading={bal.loading && !bal.data} />}
        {canPay && <StatCard label="Élèves avec un solde dû" value={dueRows.length} icon="users" tone="danger" loading={bal.loading && !bal.data} />}
      </div>
      {canPay && <Tabs value={tab} onChange={setTab} tabs={[{ value: 'receipts', label: 'Reçus', count: data?.length ?? 0 }, { value: 'balances', label: 'Soldes et impayés', count: dueRows.length }]} />}
      {tab === 'receipts' || !canPay ? <DataTable cols={cols} rows={data} loading={loading && !data} /> : (
        <>
          <div className="mb-4"><select className={`${inp} sm:w-56`} value={only} onChange={(e) => setOnly(e.target.value)} aria-label="Filtre des soldes"><option value="due">Soldes dus uniquement</option><option value="all">Tous les élèves</option></select></div>
          <DataTable cols={balCols} rows={shown} loading={bal.loading && !bal.data} />
        </>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editId ? 'Modifier le paiement' : 'Enregistrer un paiement'} description={editId ? "L'élève ne peut pas être modifié." : 'Un message est envoyé automatiquement au parent.'}>
        <form onSubmit={submit} className="space-y-4">
          {!editId && <Field label="Élève" required><select className={inp} value={f.studentId} onChange={set('studentId')} required><option value="">Choisir</option>{students.data?.map((s) => <option key={s.id} value={s.id}>{s.lastName} {s.firstName}</option>)}</select></Field>}
          <Field label="Montant (DT)" required><input className={inp} type="number" step="0.01" min="0.01" value={f.amount} onChange={set('amount')} required /></Field>
          <Field label="Mode de paiement"><select className={inp} value={f.method} onChange={set('method')}>{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Note (facultatif)"><input className={inp} value={f.note} onChange={set('note')} /></Field>
          <ModalActions><Btn variant="secondary" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" loading={busy}>{editId ? 'Enregistrer' : 'Encaisser'}</Btn></ModalActions>
        </form>
      </Modal>
      <ConfirmDialog open={!!del} title="Supprimer ce paiement ?" loading={busy} confirmLabel="Supprimer" onCancel={() => setDel(null)} onConfirm={remove}
        message={`Le reçu ${del?.receiptNumber ?? ''} sera retiré du solde de l'élève. L'action est journalisée.`} />
      <ConfirmDialog open={!!remind} title="Envoyer un rappel ?" loading={busy} confirmLabel="Envoyer" onCancel={() => setRemind(null)} onConfirm={doRemind}
        message={`Un message sera envoyé au(x) parent(s) de ${remind?.firstName ?? ''} ${remind?.lastName ?? ''} (reste : ${fmtMoney(remind?.remaining)}). Un message envoyé ne peut plus être modifié.`} />
    </>
  );
}
'@

W 'frontend\src\pages\Messages.tsx' @'
import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useToast } from '../toast';
import { Icon } from '../icons';
import { CheckList, FieldGroup, Tabs, ta } from '../ui2';
import { Avatar, Btn, Card, ConfirmDialog, EmptyState, ErrorBanner, Field, Modal, ModalActions, PageHeader, ROLE_LABEL, Skeleton, cx, fmtDate, inp, useApi } from '../ui';

const nm = (p: any) => `${p.firstName} ${p.lastName}`;

function Compose({ state, onClose, onDone }: any) {
  const open = !!state;
  const draft = state?.draft;
  const preset = state?.preset;
  const toast = useToast();
  const rec = useApi<any[]>(open ? '/directory/recipients' : null);
  const [ids, setIds] = useState<string[]>([]);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState('');
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!state) return;
    setIds(draft ? draft.recipients.map((r: any) => r.userId) : preset?.recipientIds ?? []);
    setSubject(draft?.subject ?? preset?.subject ?? '');
    setBody(draft?.body ?? '');
  }, [state]);

  const save = async (send: boolean) => {
    if (!ids.length) return toast.error('Choisissez au moins un destinataire');
    setBusy(send ? 'send' : 'draft');
    try {
      const payload = { recipientIds: ids, subject, body };
      if (draft) {
        await api(`/messages/${draft.id}/draft`, { method: 'PATCH', body: payload });
        if (send) await api(`/messages/${draft.id}/send`, { method: 'POST' });
      } else {
        await api('/messages', { body: { ...payload, draft: !send } });
      }
      toast.success(send ? 'Message envoyé' : 'Brouillon enregistré');
      onDone();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(''); }
  };

  return (
    <Modal open={open} onClose={onClose} wide title={draft ? 'Modifier le brouillon' : 'Nouveau message'} description="Un message envoyé ne peut plus être modifié ni supprimé.">
      <form ref={form} onSubmit={(e) => { e.preventDefault(); save(true); }} className="space-y-4">
        <FieldGroup label="Destinataires" required>
          <CheckList items={(rec.data ?? []).map((p) => ({ id: p.id, label: nm(p), sub: ROLE_LABEL[p.role] }))} value={ids} onChange={setIds}
            empty={rec.loading ? 'Chargement...' : 'Aucun destinataire autorisé pour votre rôle'} />
        </FieldGroup>
        <Field label="Objet" required><input className={inp} value={subject} onChange={(e) => setSubject(e.target.value)} required maxLength={200} /></Field>
        <Field label="Message" required><textarea className={cx(ta, 'min-h-40')} value={body} onChange={(e) => setBody(e.target.value)} required maxLength={10000} /></Field>
        <ModalActions>
          <Btn variant="secondary" onClick={onClose}>Annuler</Btn>
          <Btn variant="secondary" loading={busy === 'draft'} onClick={() => { if (form.current?.reportValidity()) save(false); }}>Enregistrer le brouillon</Btn>
          <Btn type="submit" icon="send" loading={busy === 'send'}>Envoyer</Btn>
        </ModalActions>
      </form>
    </Modal>
  );
}

export default function Messages() {
  const toast = useToast();
  const [tab, setTab] = useState('inbox');
  const { data, error, loading, reload } = useApi<any[]>(`/messages/${tab}`);
  const [open, setOpen] = useState<any>(null);
  const [compose, setCompose] = useState<any>(null);
  const [delDraft, setDelDraft] = useState(false);

  const items = (data ?? []).map((r: any) => r.message
    ? { id: r.message.id, subject: r.message.subject, who: nm(r.message.sender), date: r.message.sentAt, unread: !r.readAt }
    : { id: r.id, subject: r.subject, who: `À : ${(r.recipients ?? []).map((x: any) => nm(x.user)).join(', ')}`, date: r.sentAt ?? r.createdAt, unread: false });

  const view = async (id: string) => {
    try { setOpen(await api(`/messages/${id}`)); if (tab === 'inbox') reload(); } catch (e: any) { toast.error(e.message); }
  };
  const changeTab = (t: string) => { setTab(t); setOpen(null); };
  const after = () => { setCompose(null); setOpen(null); reload(); };
  const hide = async () => {
    try { await api(`/messages/${open.id}`, { method: 'DELETE' }); toast.success('Message masqué'); after(); } catch (e: any) { toast.error(e.message); }
  };
  const sendDraft = async () => {
    try { await api(`/messages/${open.id}/send`, { method: 'POST' }); toast.success('Message envoyé'); after(); } catch (e: any) { toast.error(e.message); }
  };
  const removeDraft = async () => {
    try { await api(`/messages/${open.id}/draft`, { method: 'DELETE' }); toast.success('Brouillon supprimé'); setDelDraft(false); after(); } catch (e: any) { toast.error(e.message); setDelDraft(false); }
  };

  return (
    <>
      <PageHeader title="Messagerie" count={`${items.length} message(s)`}><Btn icon="plus" onClick={() => setCompose({})}>Nouveau message</Btn></PageHeader>
      <ErrorBanner msg={error} />
      <Tabs value={tab} onChange={changeTab} tabs={[{ value: 'inbox', label: 'Reçus' }, { value: 'sent', label: 'Envoyés' }, { value: 'drafts', label: 'Brouillons' }]} />
      <div className="grid gap-6 md:grid-cols-[360px_1fr]">
        <Card className={cx('p-2 sm:p-2', open && 'hidden md:block')}>
          {loading && !data && <div className="space-y-3 p-3"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>}
          {data?.length === 0 && <EmptyState icon="message" title="Aucun message" text={tab === 'inbox' ? 'Vos messages et notifications de paiement apparaîtront ici.' : tab === 'sent' ? "Vous n'avez encore rien envoyé." : "Aucun brouillon."} />}
          <ul>
            {items.map((m) => (
              <li key={m.id}>
                <button onClick={() => view(m.id)} className={cx('flex w-full items-start gap-3 rounded-lg p-3 text-left hover:bg-surface2', open?.id === m.id && 'bg-surface2')}>
                  <Avatar name={m.who.replace('À : ', '')} />
                  <span className="min-w-0 flex-1">
                    <span className={cx('block truncate text-sm', m.unread ? 'font-semibold text-ink' : 'text-muted')}>{m.subject}</span>
                    <span className="block truncate text-xs text-muted">{m.who} · {fmtDate(m.date)}</span>
                  </span>
                  {m.unread && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand" aria-label="Non lu" />}
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <Card className={cx(!open && 'hidden md:block')}>
          {!open ? <EmptyState icon="message" title="Sélectionnez un message" text="Choisissez une conversation dans la liste." /> : (
            <>
              <button onClick={() => setOpen(null)} className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink md:hidden"><Icon name="arrowLeft" size={16} />Retour</button>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-ink">{open.subject}</h2>
                  <p className="mt-0.5 text-xs text-muted">De {nm(open.sender)} · {open.sentAt ? fmtDate(open.sentAt) : 'Brouillon'}</p>
                  <p className="mt-0.5 text-xs text-muted">À : {open.recipients.map((r: any) => nm(r.user)).join(', ')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {tab === 'inbox' && <Btn variant="secondary" icon="send" onClick={() => setCompose({ preset: { recipientIds: [open.senderId], subject: `Re: ${open.subject}` } })}>Répondre</Btn>}
                  {tab === 'inbox' && <Btn variant="secondary" icon="trash" onClick={hide}>Masquer</Btn>}
                  {tab === 'drafts' && <Btn variant="secondary" icon="edit" onClick={() => setCompose({ draft: open })}>Modifier</Btn>}
                  {tab === 'drafts' && <Btn variant="secondary" icon="trash" onClick={() => setDelDraft(true)}>Supprimer</Btn>}
                  {tab === 'drafts' && <Btn icon="send" onClick={sendDraft}>Envoyer</Btn>}
                </div>
              </div>
              <pre className="mt-5 whitespace-pre-wrap font-sans text-sm leading-6 text-ink">{open.body}</pre>
              <p className="mt-6 border-t border-line pt-3 text-xs text-muted">Les messages envoyés sont immuables. Masquer retire seulement le message de votre boîte.</p>
            </>
          )}
        </Card>
      </div>
      <Compose state={compose} onClose={() => setCompose(null)} onDone={after} />
      <ConfirmDialog open={delDraft} title="Supprimer ce brouillon ?" confirmLabel="Supprimer" onCancel={() => setDelDraft(false)} onConfirm={removeDraft} message="Le brouillon sera définitivement supprimé." />
    </>
  );
}
'@

Write-Host 'Frontend v3 ecrit.' -ForegroundColor Green
if (-not $NoStart) {
    Set-Location (Join-Path $Root 'frontend')
    Write-Host 'Front : http://localhost:5173  (le backend doit tourner sur :3000)' -ForegroundColor Green
    npm run dev
}