import { FormEvent, useState } from 'react';
import { api } from '../api';
import { useToast } from '../toast';
import { Badge, Btn, ConfirmDialog, DataTable, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, inp, useApi } from '../ui';

const blank = { name: '', capacity: 25, isAvailable: true };

export default function Rooms() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<any[]>('/rooms');
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [f, setF] = useState<any>(blank);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<any>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    const body = { name: f.name.trim(), capacity: Number(f.capacity), isAvailable: !!f.isAvailable };
    try {
      if (editId) await api(`/rooms/${editId}`, { method: 'PATCH', body }); else await api('/rooms', { body });
      toast.success(editId ? 'Salle modifiée' : 'Salle ajoutée'); setOpen(false); reload();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api(`/rooms/${del.id}`, { method: 'DELETE' }); toast.success('Salle supprimée'); reload(); }
    catch (err: any) { toast.error(err.message); } finally { setBusy(false); setDel(null); }
  };

  const cols = [
    { key: 'n', header: 'Salle', render: (r: any) => <span className="font-medium">{r.name}</span> },
    { key: 'c', header: 'Capacité', render: (r: any) => `${r.capacity} places` },
    { key: 's', header: 'Disponibilité', render: (r: any) => <Badge tone={r.isAvailable ? 'ok' : 'neutral'}>{r.isAvailable ? 'Disponible' : 'Indisponible'}</Badge> },
    { key: 'u', header: 'Cours planifiés', render: (r: any) => r._count.slots },
    { key: 'a', header: <span className="sr-only">Actions</span>, className: 'w-14 text-right', render: (r: any) => (
      <RowMenu items={[
        { label: 'Modifier', icon: 'edit', onClick: () => { setEditId(r.id); setF({ name: r.name, capacity: r.capacity, isAvailable: r.isAvailable }); setOpen(true); } },
        { label: 'Supprimer', icon: 'trash', danger: true, onClick: () => setDel(r) },
      ]} />) },
  ];

  return (
    <>
      <PageHeader title="Salles" count={`${data?.length ?? 0} salle(s)`}><Btn icon="plus" onClick={() => { setEditId(null); setF(blank); setOpen(true); }}>Ajouter une salle</Btn></PageHeader>
      <ErrorBanner msg={error} />
      <DataTable cols={cols} rows={data} loading={loading && !data} />
      <Modal open={open} onClose={() => setOpen(false)} title={editId ? 'Modifier la salle' : 'Ajouter une salle'}>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Nom de la salle" required><input className={inp} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={60} /></Field>
          <Field label="Capacité (places)" required><input className={inp} type="number" min={1} max={500} value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value })} required /></Field>
          <label className="flex min-h-11 items-center gap-3 text-sm text-ink">
            <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={f.isAvailable} onChange={(e) => setF({ ...f, isAvailable: e.target.checked })} />
            Salle disponible pour l'emploi du temps
          </label>
          <ModalActions><Btn variant="secondary" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" loading={busy}>Enregistrer</Btn></ModalActions>
        </form>
      </Modal>
      <ConfirmDialog open={!!del} loading={busy} confirmLabel="Supprimer" onCancel={() => setDel(null)} onConfirm={remove}
        title="Supprimer cette salle ?" message="La suppression est refusée si des cours sont planifiés dans cette salle." />
    </>
  );
}
