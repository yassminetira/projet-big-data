import { FormEvent, useState } from 'react';
import { api } from '../api';
import { useSchool } from '../school';
import { useToast } from '../toast';
import { Badge, Btn, ConfirmDialog, DataTable, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, fmtDate, inp, useApi } from '../ui';

const KINDS: Record<string, string> = { CONTROL: 'Contrôle', SUPERVISED: 'Devoir surveillé', EXAM: 'Examen', ORAL: 'Oral' };
const blank = { classId: '', subjectId: '', title: '', date: '', term: 1, maxScore: 20, kind: 'CONTROL' };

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
    setF({ classId: e.classId, subjectId: e.subjectId, title: e.title, date: e.date.slice(0, 10), term: e.term, maxScore: e.maxScore, kind: e.kind ?? 'CONTROL' });
    setOpen(true);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      if (editId) await api(`/evaluations/${editId}`, { method: 'PATCH', body: { title: f.title, date: f.date, term: Number(f.term), maxScore: Number(f.maxScore), kind: f.kind } });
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
    { key: 't', header: 'Contrôle', render: (e: any) => <div><div className="font-medium">{e.title}</div><div className="text-xs text-muted">{e.subject.name} · {KINDS[e.kind] ?? 'Contrôle'}</div></div> },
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
          <Field label="Type d'évaluation"><select className={inp} value={f.kind} onChange={set('kind')}><option value="CONTROL">Contrôle</option><option value="SUPERVISED">Devoir surveillé</option><option value="EXAM">Examen</option><option value="ORAL">Oral de synthèse</option></select></Field>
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
