import { FormEvent, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../toast';
import { Badge, Btn, ConfirmDialog, DataTable, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, YEAR, inp, useApi } from '../ui';

const blank = { level: '', section: '', capacity: 25, schoolYear: YEAR };

export default function Classes() {
  const { user } = useAuth();
  const toast = useToast();
  const admin = user.role === 'ADMIN';
  const { data, error, loading, reload } = useApi<any[]>('/classes');
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [f, setF] = useState<any>(blank);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<any>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  const openNew = () => { setEditId(null); setF(blank); setOpen(true); };
  const openEdit = (c: any) => { setEditId(c.id); setF({ level: c.level, section: c.section, capacity: c.capacity, schoolYear: c.schoolYear }); setOpen(true); };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    const body = { ...f, capacity: Number(f.capacity) };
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

  const cols = [
    { key: 'n', header: 'Classe', render: (c: any) => <span className="font-medium">{c.level} {c.section}</span> },
    { key: 'y', header: 'Année', render: (c: any) => c.schoolYear },
    { key: 'e', header: 'Effectif', render: (c: any) => {
      const full = c._count.students >= c.capacity;
      return (<div className="flex items-center gap-3"><span>{c._count.students} / {c.capacity}</span>{full && <Badge tone="danger">Pleine</Badge>}</div>);
    } },
    ...(admin ? [{ key: 'a', header: <span className="sr-only">Actions</span>, className: 'w-14 text-right', render: (c: any) => (
      <RowMenu items={[{ label: 'Modifier', icon: 'edit', onClick: () => openEdit(c) }, { label: 'Supprimer', icon: 'trash', danger: true, onClick: () => setDel(c) }]} />) }] : []),
  ];

  return (
    <>
      <PageHeader title="Classes" count={`${data?.length ?? 0} classe(s)`}>{admin && <Btn icon="plus" onClick={openNew}>Ajouter une classe</Btn>}</PageHeader>
      <ErrorBanner msg={error} />
      <DataTable cols={cols} rows={data} loading={loading && !data} />
      <Modal open={open} onClose={() => setOpen(false)} title={editId ? 'Modifier la classe' : 'Ajouter une classe'}>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Niveau (CP, CE1...)" required><input className={inp} value={f.level} onChange={set('level')} required /></Field>
          <Field label="Section (A, B...)" required><input className={inp} value={f.section} onChange={set('section')} required /></Field>
          <Field label="Capacité maximale" required><input className={inp} type="number" min={1} value={f.capacity} onChange={set('capacity')} required /></Field>
          <Field label="Année scolaire" required><input className={inp} value={f.schoolYear} onChange={set('schoolYear')} required /></Field>
          <div className="sm:col-span-2"><ModalActions><Btn variant="secondary" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" loading={busy}>Enregistrer</Btn></ModalActions></div>
        </form>
      </Modal>
      <ConfirmDialog open={!!del} title="Supprimer cette classe ?" loading={busy} confirmLabel="Supprimer" onCancel={() => setDel(null)} onConfirm={remove}
        message="La suppression est refusée si des élèves y sont encore affectés." />
    </>
  );
}
