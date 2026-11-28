import { FormEvent, useState } from 'react';
import { api } from '../api';
import { useToast } from '../toast';
import { Avatar, Btn, ConfirmDialog, DataTable, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, SchoolBadge, StatCard, fmtDate, inp, useApi } from '../ui';

const blank = { name: '', slug: '', adminFirstName: '', adminLastName: '', adminEmail: '', adminPassword: '' };

export default function Schools() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<any[]>('/schools');
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<any>(blank);
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState<any>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const n = (st: string) => data?.filter((s) => s.status === st).length ?? 0;

  const create = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await api('/schools', { body: f }); toast.success('Établissement créé'); setOpen(false); setF(blank); reload(); }
    catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const toggle = async () => {
    setBusy(true);
    try {
      await api(`/schools/${target.id}`, { method: 'PATCH', body: { status: target.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED' } });
      toast.success(target.status === 'SUSPENDED' ? 'Établissement réactivé' : 'Établissement suspendu'); setTarget(null); reload();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };

  const cols = [
    { key: 'n', header: 'Établissement', render: (s: any) => <div className="flex items-center gap-3"><Avatar name={s.name} /><div><div className="font-medium">{s.name}</div><div className="text-xs text-muted">{s.slug}</div></div></div> },
    { key: 's', header: 'Statut', render: (s: any) => <SchoolBadge s={s} /> },
    { key: 'e', header: 'Élèves', render: (s: any) => s._count.students },
    { key: 'u', header: 'Comptes', render: (s: any) => s._count.users },
    { key: 'c', header: 'Créé le', render: (s: any) => fmtDate(s.createdAt) },
    { key: 'a', header: <span className="sr-only">Actions</span>, className: 'w-14 text-right', render: (s: any) => (
      <RowMenu items={[{ label: s.status === 'SUSPENDED' ? 'Réactiver' : 'Suspendre', icon: s.status === 'SUSPENDED' ? 'check' : 'alert', danger: s.status !== 'SUSPENDED', onClick: () => setTarget(s) }]} />) },
  ];

  return (
    <>
      <PageHeader title="Établissements" count={`${data?.length ?? 0} établissement(s)`}><Btn icon="plus" onClick={() => setOpen(true)}>Ajouter un établissement</Btn></PageHeader>
      <ErrorBanner msg={error} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total" value={data?.length ?? 0} icon="school" loading={loading && !data} />
        <StatCard label="Actifs" value={n('ACTIVE')} icon="check" tone="ok" loading={loading && !data} />
        <StatCard label="En essai" value={n('TRIAL')} icon="trend" tone="info" loading={loading && !data} />
        <StatCard label="Suspendus" value={n('SUSPENDED')} icon="alert" tone="danger" loading={loading && !data} />
      </div>
      <DataTable cols={cols} rows={data} loading={loading && !data} />

      <Modal open={open} onClose={() => setOpen(false)} wide title="Ajouter un établissement" description="Le directeur pourra ensuite créer ses classes, enseignants et élèves.">
        <form onSubmit={create}>
          <h3 className="mb-3 text-sm font-semibold text-ink">Établissement</h3>
          <div className="mb-6 grid gap-4 sm:grid-cols-2">
            <Field label="Nom de l'école" required><input className={inp} value={f.name} onChange={set('name')} required minLength={2} /></Field>
            <Field label="Identifiant (a-z, 0-9, -)" required><input className={inp} value={f.slug} onChange={set('slug')} required pattern="[a-z0-9-]+" /></Field>
          </div>
          <h3 className="mb-3 text-sm font-semibold text-ink">Compte du directeur</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Prénom" required><input className={inp} value={f.adminFirstName} onChange={set('adminFirstName')} required /></Field>
            <Field label="Nom" required><input className={inp} value={f.adminLastName} onChange={set('adminLastName')} required /></Field>
            <Field label="E-mail" required><input className={inp} type="email" value={f.adminEmail} onChange={set('adminEmail')} required /></Field>
            <Field label="Mot de passe (10 caractères min.)" required><input className={inp} type="password" value={f.adminPassword} onChange={set('adminPassword')} required minLength={10} /></Field>
          </div>
          <ModalActions><Btn variant="secondary" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" loading={busy}>Créer l'établissement</Btn></ModalActions>
        </form>
      </Modal>
      <ConfirmDialog open={!!target} loading={busy} onCancel={() => setTarget(null)} onConfirm={toggle}
        title={target?.status === 'SUSPENDED' ? 'Réactiver cet établissement ?' : 'Suspendre cet établissement ?'}
        confirmLabel={target?.status === 'SUSPENDED' ? 'Réactiver' : 'Suspendre'}
        message={target?.status === 'SUSPENDED' ? `${target?.name} pourra de nouveau se connecter.` : `Plus aucun compte de ${target?.name} ne pourra se connecter tant qu'il est suspendu.`} />
    </>
  );
}
