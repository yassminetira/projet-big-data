import { FormEvent, useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../toast';
import { Tabs, ta } from '../ui2';
import { Avatar, Badge, Btn, Card, ConfirmDialog, DataTable, EmptyState, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, Skeleton, cx, fmtDate, inp, useApi } from '../ui';

const KIND: Record<string, string> = { ABSENT: 'Absence', LATE: 'Retard' };
const STATUS: Record<string, [string, string]> = { UNJUSTIFIED: ['danger', 'Non justifiée'], PENDING: ['warn', 'En attente'], JUSTIFIED: ['ok', 'Justifiée'], REJECTED: ['neutral', 'Refusée'] };
const MARKS: [string, string][] = [['PRESENT', 'Présent'], ['ABSENT', 'Absent'], ['LATE', 'Retard']];
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function RollCall({ onSaved }: { onSaved: () => void }) {
  const toast = useToast();
  const classes = useApi<any[]>('/classes');
  const [classId, setClassId] = useState('');
  const [date, setDate] = useState(today());
  const roster = useApi<any[]>(classId ? `/absences/roster?classId=${classId}&date=${date}` : null);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (classes.data?.length && !classId) setClassId(classes.data[0].id); }, [classes.data]);
  useEffect(() => { if (roster.data) setMarks(Object.fromEntries(roster.data.map((s: any) => [s.id, s.mark]))); }, [roster.data]);

  const vals = Object.values(marks);
  const absent = vals.filter((v) => v === 'ABSENT').length;
  const late = vals.filter((v) => v === 'LATE').length;

  const save = async () => {
    setBusy(true);
    try {
      const entries = Object.entries(marks).map(([studentId, mark]) => ({ studentId, mark }));
      const r = await api('/absences/roll-call', { method: 'PUT', body: { classId, date, entries } });
      toast.success(`Appel enregistré (${r.created} nouveau(x), ${r.updated} modifié(s), ${r.removed} retiré(s))`);
      roster.reload(); onSaved();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-52"><Field label="Classe"><select className={inp} value={classId} onChange={(e) => setClassId(e.target.value)}>
          {classes.data?.map((c) => <option key={c.id} value={c.id}>{c.level} {c.section}</option>)}</select></Field></div>
        <div className="w-44"><Field label="Date"><input className={inp} type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Field></div>
        <Btn variant="secondary" onClick={() => setMarks(Object.fromEntries((roster.data ?? []).map((s: any) => [s.id, 'PRESENT'])))}>Tous présents</Btn>
      </div>
      <Card className="p-2 sm:p-3">
        {roster.loading && !roster.data && <div className="space-y-3 p-3"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div>}
        {roster.data?.length === 0 && <EmptyState icon="users" title="Aucun élève dans cette classe" />}
        <ul className="divide-y divide-line">
          {roster.data?.map((s: any) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-2 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={`${s.firstName} ${s.lastName}`} />
                <div className="min-w-0"><div className="truncate text-sm font-medium text-ink">{s.lastName} {s.firstName}</div>
                  {s.status && <div className="mt-0.5"><Badge tone={STATUS[s.status][0]}>{STATUS[s.status][1]}</Badge></div>}</div>
              </div>
              <div className="flex gap-1" role="group" aria-label={`Présence de ${s.firstName} ${s.lastName}`}>
                {MARKS.map(([v, l]) => (
                  <button key={v} type="button" aria-pressed={marks[s.id] === v} onClick={() => setMarks({ ...marks, [s.id]: v })}
                    className={cx('h-11 min-w-[76px] rounded-lg border px-3 text-sm font-medium transition-colors',
                      marks[s.id] === v ? (v === 'PRESENT' ? 'border-ok bg-ok/15 text-ink' : v === 'ABSENT' ? 'border-danger bg-danger/15 text-ink' : 'border-warn bg-warn/15 text-ink') : 'border-line text-muted hover:bg-surface2')}>
                    {marks[s.id] === v ? `✓ ${l}` : l}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </Card>
      {roster.data && roster.data.length > 0 && (
        <div className="sticky bottom-3 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3 shadow-lg">
          <span className="text-sm text-muted">{absent} absent(s) · {late} en retard · {vals.length - absent - late} présent(s)</span>
          <Btn onClick={save} loading={busy}>Enregistrer l'appel</Btn>
        </div>
      )}
    </>
  );
}

export default function Attendance() {
  const { user } = useAuth();
  const toast = useToast();
  const staff = ['ADMIN', 'TEACHER'].includes(user.role);
  const [tab, setTab] = useState(staff ? 'roll' : 'history');
  const [status, setStatus] = useState('');
  const { data, error, loading, reload } = useApi<any[]>(`/absences${status ? `?status=${status}` : ''}`);
  const [just, setJust] = useState<any>(null);
  const [reason, setReason] = useState('');
  const [del, setDel] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const justify = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await api(`/absences/${just.id}/justify`, { body: { reason } }); toast.success('Justification envoyée à la direction'); setJust(null); setReason(''); reload(); }
    catch (ex: any) { toast.error(ex.message); } finally { setBusy(false); }
  };
  const review = async (a: any, approve: boolean) => {
    try { await api(`/absences/${a.id}/review`, { method: 'PATCH', body: { approve } }); toast.success(approve ? 'Justification acceptée' : 'Justification refusée'); reload(); }
    catch (ex: any) { toast.error(ex.message); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api(`/absences/${del.id}`, { method: 'DELETE' }); toast.success('Enregistrement supprimé'); reload(); }
    catch (ex: any) { toast.error(ex.message); } finally { setBusy(false); setDel(null); }
  };

  const cols = [
    { key: 's', header: 'Élève', render: (a: any) => <div className="flex items-center gap-3"><Avatar name={`${a.student.firstName} ${a.student.lastName}`} size={32} /><div><div className="font-medium">{a.student.lastName} {a.student.firstName}</div><div className="text-xs text-muted">{a.student.class ? `${a.student.class.level} ${a.student.class.section}` : ''}</div></div></div> },
    { key: 'd', header: 'Date', render: (a: any) => new Date(a.date).toLocaleDateString('fr-FR', { timeZone: 'UTC' }) },
    { key: 'k', header: 'Type', render: (a: any) => <Badge tone={a.kind === 'ABSENT' ? 'danger' : 'warn'}>{KIND[a.kind]}</Badge> },
    { key: 't', header: 'Statut', render: (a: any) => <Badge tone={STATUS[a.status][0]}>{STATUS[a.status][1]}</Badge> },
    { key: 'r', header: 'Motif', render: (a: any) => <span className="line-clamp-2 max-w-xs text-muted">{a.reason ?? '-'}</span> },
    { key: 'a', header: <span className="sr-only">Actions</span>, className: 'text-right whitespace-nowrap', render: (a: any) => {
      const items: any[] = [];
      if (user.role === 'ADMIN' && a.status === 'PENDING') items.push({ label: 'Accepter la justification', icon: 'check', onClick: () => review(a, true) }, { label: 'Refuser la justification', icon: 'x', danger: true, onClick: () => review(a, false) });
      if (user.role === 'ADMIN') items.push({ label: 'Supprimer', icon: 'trash', danger: true, onClick: () => setDel(a) });
      return (
        <div className="flex items-center justify-end gap-1">
          {user.role === 'PARENT' && (a.status === 'UNJUSTIFIED' || a.status === 'REJECTED') && <Btn variant="secondary" onClick={() => { setJust(a); setReason(''); }}>Justifier</Btn>}
          {items.length > 0 && <RowMenu items={items} />}
        </div>
      );
    } },
  ];

  const pending = data?.filter((a) => a.status === 'PENDING').length ?? 0;
  return (
    <>
      <PageHeader title="Absences et retards" count={staff && pending ? `${pending} justification(s) à traiter` : `${data?.length ?? 0} enregistrement(s)`} />
      <ErrorBanner msg={error} />
      {staff && <Tabs value={tab} onChange={setTab} tabs={[{ value: 'roll', label: 'Faire l\'appel' }, { value: 'history', label: 'Historique', count: data?.length ?? 0 }]} />}
      {tab === 'roll' && staff ? <RollCall onSaved={reload} /> : (
        <>
          <div className="mb-4"><select className={`${inp} sm:w-60`} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filtrer par statut">
            <option value="">Tous les statuts</option>{Object.entries(STATUS).map(([k, [, l]]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <DataTable cols={cols} rows={data} loading={loading && !data} empty={<EmptyState icon="userx" title="Aucune absence ni retard" text="Les absences signalées apparaîtront ici." />} />
        </>
      )}
      <Modal open={!!just} onClose={() => setJust(null)} title="Justifier l'absence" description={just ? `${just.student.firstName} ${just.student.lastName} - ${new Date(just.date).toLocaleDateString('fr-FR', { timeZone: 'UTC' })}` : ''}>
        <form onSubmit={justify} className="space-y-4">
          <Field label="Motif" required><textarea className={ta} value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={1000} placeholder="Ex. : rendez-vous médical, maladie..." /></Field>
          <p className="text-xs text-muted">La direction validera ou refusera votre justification. Vous serez notifié de la décision.</p>
          <ModalActions><Btn variant="secondary" onClick={() => setJust(null)}>Annuler</Btn><Btn type="submit" loading={busy}>Envoyer</Btn></ModalActions>
        </form>
      </Modal>
      <ConfirmDialog open={!!del} loading={busy} confirmLabel="Supprimer" onCancel={() => setDel(null)} onConfirm={remove}
        title="Supprimer cet enregistrement ?" message="L'action est journalisée. Pour corriger une erreur d'appel, préférez refaire l'appel." />
    </>
  );
}
