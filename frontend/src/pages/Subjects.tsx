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
