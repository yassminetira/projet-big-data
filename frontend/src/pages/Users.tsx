import { FormEvent, useState } from 'react';
import { api } from '../api';
import { useToast } from '../toast';
import { Tabs, copyText, genPassword } from '../ui2';
import { Avatar, Badge, Btn, ConfirmDialog, DataTable, ErrorBanner, Field, Modal, ModalActions, PageHeader, ROLE_LABEL, RowMenu, SearchInput, fmtDate, inp, useApi } from '../ui';

const ROLES = ['TEACHER', 'PARENT', 'STUDENT', 'ACCOUNTANT', 'ADMIN'];
const PLURAL: Record<string, string> = { TEACHER: 'Enseignants', PARENT: 'Parents', STUDENT: 'Élèves', ACCOUNTANT: 'Comptabilité', ADMIN: 'Direction' };
const TONE: Record<string, string> = { ADMIN: 'special', TEACHER: 'info', PARENT: 'brand', STUDENT: 'warn', ACCOUNTANT: 'ok' };
const blank = { role: 'TEACHER', firstName: '', lastName: '', email: '' };

export default function Users() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<any[]>('/users');
  const [tab, setTab] = useState('ALL');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [f, setF] = useState<any>(blank);
  const [busy, setBusy] = useState(false);
  const [creds, setCreds] = useState<any>(null);
  const [reset, setReset] = useState<any>(null);
  const [toggle, setToggle] = useState<any>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  const all = data ?? [];
  const rows = all.filter((u) => (tab === 'ALL' || u.role === tab) && `${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(search.toLowerCase()));
  const tabs = [{ value: 'ALL', label: 'Tous', count: all.length }, ...ROLES.map((r) => ({ value: r, label: PLURAL[r], count: all.filter((u) => u.role === r).length }))];

  const openNew = () => { setEditId(null); setF({ ...blank, role: ROLES.includes(tab) ? tab : 'TEACHER' }); setOpen(true); };
  const openEdit = (u: any) => { setEditId(u.id); setF({ role: u.role, firstName: u.firstName, lastName: u.lastName, email: u.email }); setOpen(true); };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      if (editId) {
        await api(`/users/${editId}`, { method: 'PATCH', body: { firstName: f.firstName, lastName: f.lastName } });
        toast.success('Compte modifié');
      } else {
        const password = genPassword();
        const email = f.email.trim().toLowerCase();
        await api('/users', { body: { ...f, email, password } });
        setCreds({ title: 'Compte créé', email, password });
      }
      setOpen(false); reload();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const doReset = async () => {
    setBusy(true);
    try {
      const password = genPassword();
      await api(`/users/${reset.id}`, { method: 'PATCH', body: { password } });
      setCreds({ title: 'Mot de passe réinitialisé', email: reset.email, password }); setReset(null);
    } catch (err: any) { toast.error(err.message); setReset(null); } finally { setBusy(false); }
  };
  const doToggle = async () => {
    setBusy(true);
    try {
      await api(`/users/${toggle.id}`, { method: 'PATCH', body: { isActive: !toggle.isActive } });
      toast.success(toggle.isActive ? 'Compte désactivé' : 'Compte réactivé'); setToggle(null); reload();
    } catch (err: any) { toast.error(err.message); setToggle(null); } finally { setBusy(false); }
  };
  const copy = () => { copyText(`Identifiant : ${creds.email}\nMot de passe : ${creds.password}`); toast.success('Copié'); };

  const cols = [
    { key: 'n', header: 'Utilisateur', render: (u: any) => (
      <div className="flex items-center gap-3"><Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatar} />
        <div><div className="font-medium">{u.lastName} {u.firstName}</div><div className="text-xs text-muted">{u.email}</div></div></div>) },
    { key: 'r', header: 'Rôle', render: (u: any) => <Badge tone={TONE[u.role]}>{ROLE_LABEL[u.role]}</Badge> },
    { key: 's', header: 'Statut', render: (u: any) => <Badge tone={u.isActive ? 'ok' : 'neutral'}>{u.isActive ? 'Actif' : 'Désactivé'}</Badge> },
    { key: 'c', header: 'Créé le', render: (u: any) => fmtDate(u.createdAt) },
    { key: 'a', header: <span className="sr-only">Actions</span>, className: 'w-14 text-right', render: (u: any) => (
      <RowMenu items={[
        { label: 'Modifier', icon: 'edit', onClick: () => openEdit(u) },
        { label: 'Nouveau mot de passe', icon: 'key', onClick: () => setReset(u) },
        { label: u.isActive ? 'Désactiver' : 'Réactiver', icon: u.isActive ? 'alert' : 'check', danger: u.isActive, onClick: () => setToggle(u) },
      ]} />) },
  ];

  return (
    <>
      <PageHeader title="Utilisateurs" count={`${all.length} compte(s)`}><Btn icon="plus" onClick={openNew}>Ajouter un compte</Btn></PageHeader>
      <ErrorBanner msg={error} />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <div className="mb-4"><SearchInput value={search} onChange={setSearch} placeholder="Nom ou e-mail" /></div>
      <DataTable cols={cols} rows={rows} loading={loading && !data} />

      <Modal open={open} onClose={() => setOpen(false)} title={editId ? 'Modifier le compte' : 'Ajouter un compte'}
        description={editId ? undefined : 'Un mot de passe est généré automatiquement et affiché une seule fois.'}>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Rôle" required><select className={inp} value={f.role} onChange={set('role')} disabled={!!editId}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></Field>
          <Field label="E-mail" required><input className={inp} type="email" value={f.email} onChange={set('email')} required disabled={!!editId} /></Field>
          <Field label="Prénom" required><input className={inp} value={f.firstName} onChange={set('firstName')} required /></Field>
          <Field label="Nom" required><input className={inp} value={f.lastName} onChange={set('lastName')} required /></Field>
          <div className="sm:col-span-2"><ModalActions><Btn variant="secondary" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" loading={busy}>{editId ? 'Enregistrer' : 'Créer le compte'}</Btn></ModalActions></div>
        </form>
      </Modal>

      <Modal open={!!creds} onClose={() => setCreds(null)} title={creds?.title ?? ''} description="Notez ce mot de passe maintenant : il ne sera plus jamais affiché.">
        {creds && (
          <>
            <dl className="space-y-3 rounded-lg bg-surface2 p-4 text-sm">
              <div><dt className="text-xs text-muted">Identifiant</dt><dd className="font-medium text-ink">{creds.email}</dd></div>
              <div><dt className="text-xs text-muted">Mot de passe</dt><dd className="select-all font-mono text-base font-semibold text-ink">{creds.password}</dd></div>
            </dl>
            <ModalActions><Btn variant="secondary" icon="copy" onClick={copy}>Copier</Btn><Btn onClick={() => setCreds(null)}>J'ai noté le mot de passe</Btn></ModalActions>
          </>
        )}
      </Modal>
      <ConfirmDialog open={!!reset} loading={busy} confirmLabel="Générer" onCancel={() => setReset(null)} onConfirm={doReset}
        title="Générer un nouveau mot de passe ?" message={`L'ancien mot de passe de ${reset?.firstName ?? ''} ${reset?.lastName ?? ''} ne fonctionnera plus.`} />
      <ConfirmDialog open={!!toggle} loading={busy} confirmLabel={toggle?.isActive ? 'Désactiver' : 'Réactiver'} onCancel={() => setToggle(null)} onConfirm={doToggle}
        title={toggle?.isActive ? 'Désactiver ce compte ?' : 'Réactiver ce compte ?'}
        message={toggle?.isActive ? "La personne ne pourra plus se connecter. Son historique est conservé." : 'La personne pourra de nouveau se connecter.'} />
    </>
  );
}
