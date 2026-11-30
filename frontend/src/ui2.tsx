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
        <button type="button" onClick={toggleAll} className="whitespace-nowrap px-2 text-xs font-medium text-brand-text hover:underline">{allOn ? 'Tout retirer' : 'Tout choisir'}</button>
      </div>
      <ul className="max-h-48 overflow-y-auto p-1">
        {list.length === 0 && <li className="px-3 py-3 text-sm text-muted">{empty}</li>}
        {list.map((i: any) => (
          <li key={i.id}>
            <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 text-sm hover:bg-surface2">
              <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={value.includes(i.id)} onChange={() => toggle(i.id)} />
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
