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
