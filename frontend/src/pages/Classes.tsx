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
