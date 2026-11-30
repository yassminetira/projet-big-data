import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { Icon } from './icons';

export const YEAR = '2026-2027';
export const cx = (...a: any[]) => a.filter(Boolean).join(' ');
export const fmtMoney = (n: any) => `${Number(n ?? 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} DT`;
export const fmtDate = (d: any) => (d ? new Date(d).toLocaleDateString('fr-FR') : '-');
export const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: 'Super administrateur', ADMIN: 'Direction', TEACHER: 'Enseignant',
  PARENT: 'Parent', STUDENT: 'Élève', ACCOUNTANT: 'Comptabilité',
};

export function useApi<T = any>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!!path);
  const reload = useCallback(() => {
    if (!path) return;
    setLoading(true);
    api<T>(path).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [path]);
  useEffect(reload, [reload]);
  return { data, error, loading, reload };
}

export function useDebounced<T>(v: T, ms = 300) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

export const inp = 'h-11 sm:h-[42px] w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted/70 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/25 disabled:opacity-60';

export const Spinner = () => <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />;

const VARIANT: Record<string, string> = {
  primary: 'bg-brand text-white hover:bg-brand-dark',
  secondary: 'border border-line bg-surface text-ink hover:bg-surface2',
  danger: 'bg-danger text-white hover:bg-red-600',
  ghost: 'text-muted hover:bg-surface2 hover:text-ink',
};
export function Btn({ children, onClick, type = 'button', variant = 'primary', disabled, loading, icon, className = '' }: any) {
  return (
    <button type={type} onClick={onClick} disabled={disabled || loading}
      className={cx('inline-flex h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 sm:h-10', VARIANT[variant], className)}>
      {loading ? <Spinner /> : icon && <Icon name={icon} size={16} />}
      {children}
    </button>
  );
}

export const Field = ({ label, required, error, children }: { label: string; required?: boolean; error?: string; children: ReactNode }) => (
  <label className="block">
    <span className="mb-1.5 block text-[13px] font-medium text-ink">{label}{required && <span className="text-danger" aria-hidden="true"> *</span>}</span>
    {children}
    {error && <span className="mt-1 block text-xs text-danger">{error}</span>}
  </label>
);

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <section className={cx('rounded-xl border border-line bg-surface p-5 sm:p-6', className)}>{children}</section>
);
export const CardTitle = ({ children, right }: { children: ReactNode; right?: ReactNode }) => (
  <div className="mb-4 flex items-center justify-between gap-3">
    <h2 className="text-base font-medium text-ink">{children}</h2>{right}
  </div>
);

export function PageHeader({ title, count, children }: { title: string; count?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold text-ink">{title}</h1>
        {count && <p className="mt-0.5 text-sm text-muted">{count}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

const TONE: Record<string, string> = {
  brand: 'bg-brand/10 text-brand-text',
  ok: 'bg-ok/10 text-green-700 dark:text-green-400',
  warn: 'bg-warn/10 text-amber-700 dark:text-amber-400',
  danger: 'bg-danger/10 text-red-700 dark:text-red-400',
  info: 'bg-info/10 text-blue-700 dark:text-blue-400',
  special: 'bg-special/10 text-violet-700 dark:text-violet-300',
  neutral: 'bg-surface2 text-muted',
};
export const Badge = ({ tone = 'neutral', children }: { tone?: string; children: ReactNode }) => (
  <span className={cx('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium', TONE[tone])}>
    <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />{children}
  </span>
);

export function SchoolBadge({ s }: { s: any }) {
  if (s.subscriptionEnd && new Date(s.subscriptionEnd) < new Date()) return <Badge tone="warn">Expiré</Badge>;
  const map: Record<string, [string, string]> = { TRIAL: ['info', 'Essai'], ACTIVE: ['ok', 'Actif'], SUSPENDED: ['danger', 'Suspendu'] };
  const [t, l] = map[s.status] ?? ['neutral', s.status];
  return <Badge tone={t}>{l}</Badge>;
}

export function Avatar({ name, size = 36, src }: { name: string; size?: number; src?: string | null }) {
  if (src) return <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  const tones = ['brand', 'info', 'special', 'warn', 'ok'];
  const h = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
  return (
    <span className={cx('grid shrink-0 place-items-center rounded-full text-xs font-semibold', TONE[tones[h % tones.length]])}
      style={{ width: size, height: size }} aria-hidden="true">{initials || '?'}</span>
  );
}

export const Skeleton = ({ className = 'h-4 w-full' }: { className?: string }) => <div className={cx('skeleton', className)} aria-hidden="true" />;

export function StatCard({ label, value, icon, tone = 'brand', hint, loading }: any) {
  return (
    <div className="rounded-xl border border-line bg-surface p-5 transition-colors hover:border-brand/40">
      <div className="flex items-start justify-between">
        <span className="text-[13px] font-medium text-muted">{label}</span>
        <span className={cx('grid h-9 w-9 place-items-center rounded-lg', TONE[tone])}><Icon name={icon} /></span>
      </div>
      {loading ? <Skeleton className="mt-3 h-8 w-24" /> : <div className="mt-2 text-3xl font-semibold text-ink">{value}</div>}
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function EmptyState({ icon = 'file', title, text, action }: any) {
  return (
    <div className="flex flex-col items-center px-4 py-12 text-center">
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-surface2 text-muted"><Icon name={icon} size={22} /></span>
      <p className="font-medium text-ink">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function BarList({ data }: { data: { label: string; value: number; max?: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.max ?? d.value));
  return (
    <ul className="space-y-3">
      {data.map((d) => (
        <li key={d.label} title={`${d.label} : ${d.value}`} className="flex items-center gap-3 text-sm">
          <span className="w-24 shrink-0 truncate text-muted">{d.label}</span>
          <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface2">
            <span className="block h-full rounded-full bg-brand transition-all duration-500" style={{ width: `${(d.value / max) * 100}%` }} />
          </span>
          <span className="w-8 text-right font-medium text-ink">{d.value}</span>
        </li>
      ))}
    </ul>
  );
}

export function Modal({ open, title, description, onClose, children, wide }: any) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    document.addEventListener('keydown', esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => box.current?.querySelector<HTMLElement>('input,select,textarea')?.focus(), 60);
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = prev; clearTimeout(t); };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="anim-fade absolute inset-0 bg-slate-900/50" onClick={onClose} />
      <div ref={box} role="dialog" aria-modal="true" aria-label={title}
        className={cx('anim-pop relative flex max-h-[92vh] w-full flex-col rounded-t-2xl border border-line bg-surface shadow-xl sm:rounded-2xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')}>
        <div className="flex items-start justify-between gap-4 border-b border-line p-5">
          <div>
            <h2 className="text-lg font-semibold text-ink">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
          </div>
          <button onClick={onClose} aria-label="Fermer" className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface2"><Icon name="x" /></button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export const ModalActions = ({ children }: { children: ReactNode }) => <div className="mt-6 flex flex-wrap justify-end gap-2">{children}</div>;

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirmer', onConfirm, onCancel, loading }: any) {
  return (
    <Modal open={open} title={title} onClose={onCancel}>
      <p className="text-sm text-muted">{message}</p>
      <ModalActions>
        <Btn variant="secondary" onClick={onCancel}>Annuler</Btn>
        <Btn variant="danger" onClick={onConfirm} loading={loading}>{confirmLabel}</Btn>
      </ModalActions>
    </Modal>
  );
}

export function Menu({ button, buttonClass, items, header, label = 'Menu' }: any) {
  const [pos, setPos] = useState<any>(null);
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('click', close); window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close); window.removeEventListener('keydown', esc);
    };
  }, [pos]);
  return (
    <>
      <button ref={ref} type="button" aria-label={label} aria-haspopup="menu" aria-expanded={!!pos} className={buttonClass}
        onClick={(e) => {
          e.stopPropagation();
          const r = ref.current!.getBoundingClientRect();
          setPos(pos ? null : { top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) });
        }}>{button}</button>
      {pos && (
        <div role="menu" onClick={(e) => e.stopPropagation()} style={{ top: pos.top, right: pos.right }}
          className="anim-pop fixed z-50 min-w-48 rounded-xl border border-line bg-surface p-1 shadow-lg">
          {header && <div className="border-b border-line px-3 py-2">{header}</div>}
          {items.map((it: any) => (
            <button key={it.label} role="menuitem" onClick={() => { setPos(null); it.onClick(); }}
              className={cx('flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-surface2', it.danger ? 'text-danger' : 'text-ink')}>
              {it.icon && <Icon name={it.icon} size={16} />}{it.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

export const RowMenu = ({ items }: { items: any[] }) => (
  <Menu label="Actions" items={items} button={<Icon name="more" />}
    buttonClass="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-surface2 hover:text-ink" />
);

export function DataTable({ cols, rows, loading, empty, pageSize = 10 }: any) {
  const [page, setPage] = useState(1);
  const total = rows?.length ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  useEffect(() => { if (page > pages) setPage(pages); }, [pages, page]);
  const slice = (rows ?? []).slice((page - 1) * pageSize, page * pageSize);
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="bg-surface2 text-left text-xs font-medium text-muted">
              {cols.map((c: any) => <th key={c.key} scope="col" className={cx('px-4 py-3', c.className)}>{c.header}</th>)}
            </tr>
          </thead>
          <tbody>
            {loading && [0, 1, 2, 3, 4].map((i) => (
              <tr key={i} className="border-t border-line">{cols.map((c: any) => <td key={c.key} className="px-4 py-4"><Skeleton /></td>)}</tr>
            ))}
            {!loading && slice.map((r: any, i: number) => (
              <tr key={r.id ?? i} className="border-t border-line transition-colors hover:bg-surface2/60">
                {cols.map((c: any) => <td key={c.key} className={cx('px-4 py-3 text-ink', c.className)}>{c.render(r)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!loading && total === 0 && (empty ?? <EmptyState title="Aucun résultat" text="Il n'y a rien à afficher pour le moment." />)}
      {!loading && total > pageSize && (
        <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm text-muted">
          <span>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} sur {total}</span>
          <div className="flex gap-1">
            <button aria-label="Page précédente" disabled={page === 1} onClick={() => setPage(page - 1)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-surface2 disabled:opacity-40"><Icon name="chevronLeft" /></button>
            <button aria-label="Page suivante" disabled={page === pages} onClick={() => setPage(page + 1)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-surface2 disabled:opacity-40"><Icon name="chevronRight" /></button>
          </div>
        </div>
      )}
    </div>
  );
}

export const SearchInput = ({ value, onChange, placeholder = 'Rechercher...' }: any) => (
  <div className="relative w-full sm:w-72">
    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"><Icon name="search" size={16} /></span>
    <input className={cx(inp, 'pl-9')} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
  </div>
);

export const ErrorBanner = ({ msg }: { msg?: string }) =>
  msg ? <div role="alert" className="mb-4 rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">{msg}</div> : null;
