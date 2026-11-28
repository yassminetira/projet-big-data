import { FormEvent, useState } from 'react';
import { api, openPdf } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../toast';
import { Avatar, Badge, Btn, ConfirmDialog, DataTable, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, StatCard, fmtDate, fmtMoney, inp, useApi } from '../ui';

const METHODS: Record<string, string> = { CASH: 'Espèces', TRANSFER: 'Virement', MOBILE_MONEY: 'Mobile money' };

export default function Payments() {
  const { user } = useAuth();
  const toast = useToast();
  const canPay = user.role === 'ADMIN' || user.role === 'ACCOUNTANT';
  const { data, error, loading, reload } = useApi<any[]>('/payments');
  const students = useApi<any[]>(canPay ? '/students' : null);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<any>({ studentId: '', amount: '', method: 'CASH' });
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<any>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const total = data?.reduce((a, p) => a + Number(p.amount), 0) ?? 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      const r = await api('/payments', { body: { ...f, amount: Number(f.amount) } });
      toast.success(`Paiement enregistré. Solde restant : ${fmtMoney(r.balance.remaining)}`);
      setOpen(false); setF({ ...f, amount: '' }); reload();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api(`/payments/${del.id}`, { method: 'DELETE' }); toast.success('Paiement supprimé'); setDel(null); reload(); }
    catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };

  const cols = [
    { key: 'r', header: 'Reçu', render: (p: any) => <span className="font-medium">{p.receiptNumber}</span> },
    { key: 's', header: 'Élève', render: (p: any) => <div className="flex items-center gap-3"><Avatar name={`${p.student.firstName} ${p.student.lastName}`} size={32} />{p.student.lastName} {p.student.firstName}</div> },
    { key: 'm', header: 'Montant', render: (p: any) => <span className="font-semibold">{fmtMoney(p.amount)}</span> },
    { key: 'mo', header: 'Mode', render: (p: any) => <Badge tone="info">{METHODS[p.method]}</Badge> },
    { key: 'd', header: 'Date', render: (p: any) => fmtDate(p.paidAt) },
    { key: 'a', header: <span className="sr-only">Actions</span>, className: 'w-14 text-right', render: (p: any) => (
      <RowMenu items={[
        { label: 'Reçu PDF', icon: 'file', onClick: () => openPdf(`/payments/${p.id}/receipt`).catch((e) => toast.error(e.message)) },
        ...(user.role === 'ADMIN' ? [{ label: 'Supprimer', icon: 'trash', danger: true, onClick: () => setDel(p) }] : []),
      ]} />) },
  ];

  return (
    <>
      <PageHeader title="Paiements" count={`${data?.length ?? 0} reçu(s)`}>{canPay && <Btn icon="plus" onClick={() => setOpen(true)}>Enregistrer un paiement</Btn>}</PageHeader>
      <ErrorBanner msg={error} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total encaissé" value={fmtMoney(total)} icon="wallet" tone="ok" loading={loading && !data} />
        <StatCard label="Nombre de reçus" value={data?.length ?? 0} icon="file" tone="info" loading={loading && !data} />
      </div>
      <DataTable cols={cols} rows={data} loading={loading && !data} />
      <Modal open={open} onClose={() => setOpen(false)} title="Enregistrer un paiement" description="Un message est envoyé automatiquement au parent.">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Élève" required><select className={inp} value={f.studentId} onChange={set('studentId')} required><option value="">Choisir</option>{students.data?.map((s) => <option key={s.id} value={s.id}>{s.lastName} {s.firstName}</option>)}</select></Field>
          <Field label="Montant (DT)" required><input className={inp} type="number" step="0.01" min="0.01" value={f.amount} onChange={set('amount')} required /></Field>
          <Field label="Mode de paiement"><select className={inp} value={f.method} onChange={set('method')}>{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <ModalActions><Btn variant="secondary" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" loading={busy}>Encaisser</Btn></ModalActions>
        </form>
      </Modal>
      <ConfirmDialog open={!!del} title="Supprimer ce paiement ?" loading={busy} confirmLabel="Supprimer" onCancel={() => setDel(null)} onConfirm={remove}
        message={`Le reçu ${del?.receiptNumber ?? ''} sera retiré du solde de l'élève. L'action est journalisée.`} />
    </>
  );
}
