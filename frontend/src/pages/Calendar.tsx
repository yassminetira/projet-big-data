import { FormEvent, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../toast';
import { Icon } from '../icons';
import { ta } from '../ui2';
import { DOT, T, TILE, TYPES, dayLabel, keyOf, pad, todayKey } from '../calendarUtil';
import { Badge, Btn, Card, ConfirmDialog, EmptyState, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, Skeleton, cx, inp, useApi } from '../ui';

const EVENT_TYPES = ['EVENT', 'EXAM', 'ORAL', 'HOLIDAY'];
const blankEv = { title: '', type: 'EVENT', date: '', start: '', classId: '', description: '' };

function ItemRow({ it, onEdit, onDelete, onOpen }: any) {
  const t = T(it.type);
  return (
    <li className="flex items-start gap-3 py-3">
      <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-lg', TILE[t.tone])}><Icon name={t.icon} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-medium text-ink">{it.title}</span><Badge tone={t.tone}>{t.label}</Badge></div>
        <div className="mt-0.5 text-xs text-muted">{it.time ? `${it.time} · ` : ''}{it.subtitle}</div>
      </div>
      {it.editable
        ? <RowMenu items={[{ label: 'Modifier', icon: 'edit', onClick: () => onEdit(it) }, { label: 'Supprimer', icon: 'trash', danger: true, onClick: () => onDelete(it) }]} />
        : it.link && <Btn variant="ghost" onClick={() => onOpen(it.link)}>Voir</Btn>}
    </li>
  );
}

export default function Calendar() {
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const admin = user.role === 'ADMIN';
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [sel, setSel] = useState(todayKey());
  const [view, setView] = useState('month');
  const [active, setActive] = useState<string[]>(Object.keys(TYPES));
  const [ev, setEv] = useState<any>(null);
  const [del, setDel] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const days = useMemo(() => {
    const off = (cursor.getDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, i) => new Date(cursor.getFullYear(), cursor.getMonth(), 1 - off + i));
  }, [cursor]);
  const { data, error, loading, reload } = useApi<any[]>(`/calendar?from=${keyOf(days[0])}&to=${keyOf(days[41])}`);
  const classes = useApi<any[]>(admin ? '/classes' : null);
  const items = useMemo(() => (data ?? []).filter((i) => active.includes(i.type)), [data, active]);
  const byDay = useMemo(() => {
    const m: Record<string, any[]> = {};
    for (const i of items) (m[i.date] ||= []).push(i);
    return m;
  }, [items]);
  const monthKey = `${cursor.getFullYear()}-${pad(cursor.getMonth() + 1)}`;
  const monthDays = Object.keys(byDay).filter((k) => k.startsWith(monthKey)).sort();
  const today = todayKey();
  const shift = (n: number) => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + n, 1));

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    const body = { title: ev.title.trim(), type: ev.type, date: ev.date, start: ev.start || null, classId: ev.classId || null, description: ev.description };
    try {
      if (ev.id) await api(`/events/${ev.id}`, { method: 'PATCH', body }); else await api('/events', { body });
      toast.success(ev.id ? 'Événement modifié' : 'Événement ajouté'); setEv(null); reload();
    } catch (ex: any) { toast.error(ex.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api(`/events/${del.ref}`, { method: 'DELETE' }); toast.success('Événement supprimé'); reload(); }
    catch (ex: any) { toast.error(ex.message); } finally { setBusy(false); setDel(null); }
  };
  const openEdit = (it: any) => setEv({ ...it.event });

  const list = (k: string) => (
    <ul className="divide-y divide-line">
      {(byDay[k] ?? []).map((it) => <ItemRow key={it.id} it={it} onEdit={openEdit} onDelete={setDel} onOpen={(l: string) => nav(l)} />)}
    </ul>
  );

  return (
    <>
      <PageHeader title="Calendrier scolaire" count="Devoirs, contrôles, examens, oraux et événements">
        {user.role !== 'ACCOUNTANT' && <Link to="/timetable" className="inline-flex h-11 items-center rounded-lg border border-line px-4 text-sm font-semibold text-ink hover:bg-surface2 sm:h-10">Emploi du temps</Link>}
        {admin && <Btn icon="plus" onClick={() => setEv({ ...blankEv, date: sel })}>Ajouter un événement</Btn>}
      </PageHeader>
      <ErrorBanner msg={error} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button aria-label="Mois précédent" onClick={() => shift(-1)} className="grid h-10 w-10 place-items-center rounded-lg border border-line hover:bg-surface2"><Icon name="chevronLeft" /></button>
          <h2 className="min-w-44 text-center text-base font-semibold capitalize text-ink">{cursor.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</h2>
          <button aria-label="Mois suivant" onClick={() => shift(1)} className="grid h-10 w-10 place-items-center rounded-lg border border-line hover:bg-surface2"><Icon name="chevronRight" /></button>
          <Btn variant="secondary" className="ml-2" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); setSel(todayKey()); }}>Aujourd'hui</Btn>
        </div>
        <div className="flex gap-1" role="group" aria-label="Affichage">
          {[['month', 'Mois'], ['agenda', 'Agenda']].map(([v, l]) => (
            <button key={v} aria-pressed={view === v} onClick={() => setView(v)}
              className={cx('h-10 rounded-lg border px-4 text-sm font-medium', view === v ? 'border-brand bg-brand/10 text-ink' : 'border-line text-muted hover:bg-surface2')}>{l}</button>
          ))}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Types d'échéances">
        {Object.entries(TYPES).map(([k, t]) => {
          const on = active.includes(k);
          return (
            <button key={k} type="button" aria-pressed={on} onClick={() => setActive(on ? active.filter((x) => x !== k) : [...active, k])}
              className={cx('inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors', on ? 'border-brand bg-brand/10 text-ink' : 'border-line text-muted hover:bg-surface2')}>
              <span className={cx('h-2 w-2 rounded-full', DOT[t.tone])} />{t.label}{on && <Icon name="check" size={13} />}
            </button>
          );
        })}
      </div>

      {view === 'month' && (
        <>
          <div className="overflow-hidden rounded-xl border-b border-r border-line bg-surface">
            <div className="grid grid-cols-7">
              {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((d) => <div key={d} className="border-l border-t border-line bg-surface2 py-2 text-center text-xs font-medium text-muted">{d}</div>)}
              {days.map((d) => {
                const k = keyOf(d);
                const inMonth = d.getMonth() === cursor.getMonth();
                const its = byDay[k] ?? [];
                return (
                  <button key={k} onClick={() => setSel(k)} aria-pressed={sel === k}
                    aria-label={`${dayLabel(k, true)} : ${its.length} échéance(s)`}
                    className={cx('flex min-h-[64px] flex-col items-start gap-1 border-l border-t border-line p-1.5 text-left transition-colors hover:bg-surface2 sm:min-h-[96px] sm:p-2', sel === k && 'bg-brand/10', !inMonth && 'bg-surface2/50')}>
                    <span className={cx('grid h-6 min-w-6 place-items-center rounded-full text-xs font-medium', k === today ? 'bg-brand text-white' : inMonth ? 'text-ink' : 'text-muted')}>{d.getDate()}</span>
                    <span className="flex flex-wrap gap-0.5 sm:hidden">{its.slice(0, 4).map((i) => <span key={i.id} className={cx('h-1.5 w-1.5 rounded-full', DOT[T(i.type).tone])} />)}</span>
                    <span className="hidden w-full space-y-0.5 sm:block">
                      {its.slice(0, 2).map((i) => (
                        <span key={i.id} className="flex items-center gap-1 text-[11px] text-ink"><span className={cx('h-1.5 w-1.5 shrink-0 rounded-full', DOT[T(i.type).tone])} /><span className="truncate">{i.title}</span></span>
                      ))}
                      {its.length > 2 && <span className="text-[11px] text-muted">+{its.length - 2} autre(s)</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <Card className="mt-4">
            <h2 className="mb-1 text-base font-medium capitalize text-ink">{dayLabel(sel, true)}</h2>
            {loading && !data && <Skeleton className="mt-3 h-12" />}
            {data && !(byDay[sel]?.length) && <EmptyState icon="calendardays" title="Rien de prévu ce jour" text="Aucune échéance pour les types sélectionnés." />}
            {list(sel)}
          </Card>
        </>
      )}

      {view === 'agenda' && (
        <Card>
          {loading && !data && <Skeleton className="h-24" />}
          {data && monthDays.length === 0 && <EmptyState icon="calendardays" title="Aucune échéance ce mois-ci" text="Changez de mois ou de filtre." />}
          {monthDays.map((k) => (
            <section key={k} className="mb-2">
              <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted">{dayLabel(k, true)}</h3>
              {list(k)}
            </section>
          ))}
        </Card>
      )}

      <Modal open={!!ev} onClose={() => setEv(null)} wide title={ev?.id ? "Modifier l'événement" : 'Ajouter un événement'} description="Les personnes concernées seront notifiées.">
        {ev && (
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><Field label="Titre" required><input className={inp} value={ev.title} onChange={(e) => setEv({ ...ev, title: e.target.value })} required maxLength={200} /></Field></div>
            <Field label="Type" required><select className={inp} value={ev.type} onChange={(e) => setEv({ ...ev, type: e.target.value })}>{EVENT_TYPES.map((t) => <option key={t} value={t}>{TYPES[t].label}</option>)}</select></Field>
            <Field label="Concerne"><select className={inp} value={ev.classId} onChange={(e) => setEv({ ...ev, classId: e.target.value })}><option value="">Tout l'établissement</option>{classes.data?.map((c) => <option key={c.id} value={c.id}>{c.level} {c.section}</option>)}</select></Field>
            <Field label="Date" required><input className={inp} type="date" value={ev.date} onChange={(e) => setEv({ ...ev, date: e.target.value })} required /></Field>
            <Field label="Heure (facultatif)"><input className={inp} type="time" value={ev.start} onChange={(e) => setEv({ ...ev, start: e.target.value })} /></Field>
            <div className="sm:col-span-2"><Field label="Description"><textarea className={ta} value={ev.description} onChange={(e) => setEv({ ...ev, description: e.target.value })} maxLength={2000} /></Field></div>
            <div className="sm:col-span-2"><ModalActions><Btn variant="secondary" onClick={() => setEv(null)}>Annuler</Btn><Btn type="submit" loading={busy}>Enregistrer</Btn></ModalActions></div>
          </form>
        )}
      </Modal>
      <ConfirmDialog open={!!del} loading={busy} confirmLabel="Supprimer" onCancel={() => setDel(null)} onConfirm={remove}
        title="Supprimer cet événement ?" message={`« ${del?.title ?? ''} » sera retiré du calendrier. L'action est journalisée.`} />
    </>
  );
}
