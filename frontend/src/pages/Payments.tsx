import { FormEvent, useState } from 'react';
import { api, openPdf } from '../api';
import { useAuth } from '../auth';
import { useSchool } from '../school';
import { useToast } from '../toast';
import { Tabs } from '../ui2';
import { Avatar, Badge, Btn, ConfirmDialog, DataTable, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, StatCard, fmtDate, fmtMoney, inp, useApi } from '../ui';

const METHODS: Record<string, string> = { CASH: 'Espèces', TRANSFER: 'Virement', MOBILE_MONEY: 'Mobile money' };
const statusOf = (r: any): [string, string] =>
  r.due === 0 ? ['neutral', 'Aucun tarif'] : r.remaining <= 0 ? ['ok', 'Soldé'] : r.paid > 0 ? ['warn', 'Partiel'] : ['danger', 'Impayé'];

export default function Payments() {
  const { user } = useAuth();
  const { year } = useSchool();
  const toast = useToast();
  const canPay = user.role === 'ADMIN' || user.role === 'ACCOUNTANT';
  const [tab, setTab] = useState('receipts');
  const [only, setOnly] = useState('due');
  const { data, error, loading, reload } = useApi<any[]>('/payments');
  const students = useApi<any[]>(canPay ? '/students' : null);
  const bal = useApi<any>(canPay ? '/school/balances' : null);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [f, setF] = useState<any>({ studentId: '', amount: '', method: 'CASH', note: '' });
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<any>(null);
  const [remind, setRemind] = useState<any>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  const total = data?.reduce((a, p) => a + Number(p.amount), 0) ?? 0;
  const balRows: any[] = bal.data?.rows ?? [];
  const dueRows = balRows.filter((r) => r.remaining > 0);
  const totalDue = dueRows.reduce((a, r) => a + r.remaining, 0);
  const shown = only === 'due' ? dueRows : balRows;
  const refresh = () => { reload(); bal.reload(); };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      if (editId) {
        await api(`/payments/${editId}`, { method: 'PATCH', body: { amount: Number(f.amount), method: f.method, note: f.note || undefined } });
        toast.success('Paiement modifié');
      } else {
        const r = await api('/payments', { body: { studentId: f.studentId, amount: Number(f.amount), method: f.method, note: f.note || undefined } });
        toast.success(`Paiement enregistré. Solde restant : ${fmtMoney(r.balance.remaining)}`);
      }
      setOpen(false); refresh();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api(`/payments/${del.id}`, { method: 'DELETE' }); toast.success('Paiement supprimé'); setDel(null); refresh(); }
    catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const doRemind = async () => {
    setBusy(true);
    try {
      const s = await api(`/students/${remind.studentId}`);
      const ids = s.parents.map((p: any) => p.parentId);
      if (!ids.length) throw new Error("Aucun parent n'est lié à cet élève");
      await api('/messages', { body: {
        recipientIds: ids, subject: 'Rappel de paiement', draft: false,
        body: `Bonjour,\nLe solde de scolarité de ${remind.firstName} ${remind.lastName} pour l'année ${bal.data.year} est de ${fmtMoney(remind.remaining)}.\nMerci de régulariser la situation auprès de l'administration.`,
      } });
      toast.success('Rappel envoyé au(x) parent(s)');
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); setRemind(null); }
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
        ...(canPay ? [{ label: 'Modifier', icon: 'edit', onClick: () => { setEditId(p.id); setF({ studentId: p.studentId, amount: String(p.amount), method: p.method, note: p.note ?? '' }); setOpen(true); } }] : []),
        ...(user.role === 'ADMIN' ? [{ label: 'Supprimer', icon: 'trash', danger: true, onClick: () => setDel(p) }] : []),
      ]} />) },
  ];
  const balCols = [
    { key: 's', header: 'Élève', render: (r: any) => <div className="flex items-center gap-3"><Avatar name={`${r.firstName} ${r.lastName}`} size={32} /><div><div className="font-medium">{r.lastName} {r.firstName}</div><div className="text-xs text-muted">{r.className ?? 'Sans classe'}</div></div></div> },
    { key: 'd', header: 'Dû', render: (r: any) => fmtMoney(r.due) },
    { key: 'p', header: 'Payé', render: (r: any) => fmtMoney(r.paid) },
    { key: 'r', header: 'Reste', render: (r: any) => <span className="font-semibold">{fmtMoney(Math.max(0, r.remaining))}</span> },
    { key: 't', header: 'Statut', render: (r: any) => { const [t, l] = statusOf(r); return <Badge tone={t}>{l}</Badge>; } },
    { key: 'a', header: <span className="sr-only">Actions</span>, className: 'w-14 text-right', render: (r: any) => (
      <RowMenu items={[
        ...(r.remaining > 0 ? [{ label: 'Envoyer un rappel', icon: 'send', onClick: () => setRemind(r) }] : []),
        { label: 'Enregistrer un paiement', icon: 'wallet', onClick: () => { setEditId(null); setF({ studentId: r.studentId, amount: '', method: 'CASH', note: '' }); setOpen(true); } },
      ]} />) },
  ];

  return (
    <>
      <PageHeader title="Paiements" count={`${data?.length ?? 0} reçu(s)`}>
        {canPay && <Btn icon="plus" onClick={() => { setEditId(null); setF({ studentId: '', amount: '', method: 'CASH', note: '' }); setOpen(true); }}>Enregistrer un paiement</Btn>}
      </PageHeader>
      <ErrorBanner msg={error || bal.error} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total encaissé" value={fmtMoney(total)} icon="wallet" tone="ok" loading={loading && !data} />
        {canPay && <StatCard label="Reste à encaisser" value={fmtMoney(totalDue)} icon="alert" tone={totalDue > 0 ? 'warn' : 'ok'} hint={`Année ${bal.data?.year ?? year}`} loading={bal.loading && !bal.data} />}
        {canPay && <StatCard label="Élèves avec un solde dû" value={dueRows.length} icon="users" tone="danger" loading={bal.loading && !bal.data} />}
      </div>
      {canPay && <Tabs value={tab} onChange={setTab} tabs={[{ value: 'receipts', label: 'Reçus', count: data?.length ?? 0 }, { value: 'balances', label: 'Soldes et impayés', count: dueRows.length }]} />}
      {tab === 'receipts' || !canPay ? <DataTable cols={cols} rows={data} loading={loading && !data} /> : (
        <>
          <div className="mb-4"><select className={`${inp} sm:w-56`} value={only} onChange={(e) => setOnly(e.target.value)} aria-label="Filtre des soldes"><option value="due">Soldes dus uniquement</option><option value="all">Tous les élèves</option></select></div>
          <DataTable cols={balCols} rows={shown} loading={bal.loading && !bal.data} />
        </>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editId ? 'Modifier le paiement' : 'Enregistrer un paiement'} description={editId ? "L'élève ne peut pas être modifié." : 'Un message est envoyé automatiquement au parent.'}>
        <form onSubmit={submit} className="space-y-4">
          {!editId && <Field label="Élève" required><select className={inp} value={f.studentId} onChange={set('studentId')} required><option value="">Choisir</option>{students.data?.map((s) => <option key={s.id} value={s.id}>{s.lastName} {s.firstName}</option>)}</select></Field>}
          <Field label="Montant (DT)" required><input className={inp} type="number" step="0.01" min="0.01" value={f.amount} onChange={set('amount')} required /></Field>
          <Field label="Mode de paiement"><select className={inp} value={f.method} onChange={set('method')}>{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Note (facultatif)"><input className={inp} value={f.note} onChange={set('note')} /></Field>
          <ModalActions><Btn variant="secondary" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" loading={busy}>{editId ? 'Enregistrer' : 'Encaisser'}</Btn></ModalActions>
        </form>
      </Modal>
      <ConfirmDialog open={!!del} title="Supprimer ce paiement ?" loading={busy} confirmLabel="Supprimer" onCancel={() => setDel(null)} onConfirm={remove}
        message={`Le reçu ${del?.receiptNumber ?? ''} sera retiré du solde de l'élève. L'action est journalisée.`} />
      <ConfirmDialog open={!!remind} title="Envoyer un rappel ?" loading={busy} confirmLabel="Envoyer" onCancel={() => setRemind(null)} onConfirm={doRemind}
        message={`Un message sera envoyé au(x) parent(s) de ${remind?.firstName ?? ''} ${remind?.lastName ?? ''} (reste : ${fmtMoney(remind?.remaining)}). Un message envoyé ne peut plus être modifié.`} />
    </>
  );
}
