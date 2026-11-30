import { FormEvent, useState } from 'react';
import { api, openPdf } from '../api';
import { useAuth } from '../auth';
import { useSchool } from '../school';
import { useToast } from '../toast';
import { CheckList, FieldGroup, ta } from '../ui2';
import { PhotoPicker } from '../photo';
import { Avatar, Badge, Btn, ConfirmDialog, DataTable, ErrorBanner, Field, Modal, ModalActions, PageHeader, RowMenu, SearchInput, inp, useApi, useDebounced } from '../ui';

const blank = { matricule: '', firstName: '', lastName: '', birthDate: '', gender: '', medicalNotes: '', entryYear: '', classId: '', userId: '', parentIds: [] as string[], photo: '' };

export default function Students() {
  const { user } = useAuth();
  const { year } = useSchool();
  const toast = useToast();
  const admin = user.role === 'ADMIN';
  const staff = !['PARENT', 'STUDENT'].includes(user.role);
  const [search, setSearch] = useState('');
  const [classId, setClassId] = useState('');
  const q = useDebounced(search);
  const { data, error, loading, reload } = useApi<any[]>(`/students?search=${encodeURIComponent(q)}${classId ? `&classId=${classId}` : ''}`);
  const classes = useApi<any[]>(staff ? '/classes' : null);
  const [open, setOpen] = useState(false);
  const parents = useApi<any[]>(open && admin ? '/users?role=PARENT' : null);
  const pupils = useApi<any[]>(open && admin ? '/users?role=STUDENT' : null);
  const [editId, setEditId] = useState<string | null>(null);
  const [f, setF] = useState<any>(blank);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<any>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  const openNew = () => { setEditId(null); setF({ ...blank, entryYear: year }); setOpen(true); };
  const openEdit = async (s: any) => {
    try {
      const full = await api(`/students/${s.id}`);
      setEditId(s.id);
      setF({
        matricule: full.matricule, firstName: full.firstName, lastName: full.lastName, birthDate: full.birthDate.slice(0, 10),
        gender: full.gender ?? '', medicalNotes: full.medicalNotes ?? '', entryYear: full.entryYear, classId: full.classId ?? '',
        userId: full.userId ?? '', parentIds: full.parents.map((p: any) => p.parentId), photo: full.photo ?? '',
      });
      setOpen(true);
    } catch (e: any) { toast.error(e.message); }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    const body = { ...f, gender: f.gender || null, medicalNotes: f.medicalNotes || null, classId: f.classId || null, userId: f.userId || null, photo: f.photo || null };
    try {
      if (editId) await api(`/students/${editId}`, { method: 'PATCH', body }); else await api('/students', { body });
      toast.success(editId ? 'Dossier modifié' : 'Élève ajouté'); setOpen(false); reload();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await api(`/students/${del.id}`, { method: 'DELETE' }); toast.success('Élève supprimé'); setDel(null); reload(); }
    catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };

  const cols = [
    { key: 'n', header: 'Élève', render: (s: any) => (
      <div className="flex items-center gap-3"><Avatar name={`${s.firstName} ${s.lastName}`} src={s.photo} />
        <div><div className="font-medium">{s.lastName} {s.firstName}</div><div className="text-xs text-muted">{s.matricule}</div></div></div>) },
    { key: 'c', header: 'Classe', render: (s: any) => s.class ? <Badge tone="info">{s.class.level} {s.class.section}</Badge> : <span className="text-muted">Non affecté</span> },
    { key: 'y', header: "Année d'entrée", render: (s: any) => s.entryYear },
    { key: 'a', header: <span className="sr-only">Actions</span>, className: 'w-14 text-right', render: (s: any) => (
      <RowMenu items={[
        ...(admin ? [{ label: 'Modifier', icon: 'edit', onClick: () => openEdit(s) }] : []),
        ...[1, 2, 3].map((t) => ({ label: `Bulletin T${t} (PDF)`, icon: 'file', onClick: () => openPdf(`/students/${s.id}/bulletin.pdf?term=${t}&year=${year}`).catch((e) => toast.error(e.message)) })),
        ...(admin ? [{ label: 'Supprimer', icon: 'trash', danger: true, onClick: () => setDel(s) }] : []),
      ]} />) },
  ];

  return (
    <>
      <PageHeader title={user.role === 'PARENT' ? 'Mes enfants' : user.role === 'STUDENT' ? 'Mon profil' : 'Élèves'} count={`${data?.length ?? 0} élève(s)`}>
        {admin && <Btn icon="plus" onClick={openNew}>Ajouter un élève</Btn>}
      </PageHeader>
      <ErrorBanner msg={error} />
      {staff && (
        <div className="mb-4 flex flex-wrap gap-3">
          <SearchInput value={search} onChange={setSearch} placeholder="Nom ou matricule" />
          <select className={`${inp} sm:w-48`} value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Filtrer par classe">
            <option value="">Toutes les classes</option>
            {classes.data?.map((c) => <option key={c.id} value={c.id}>{c.level} {c.section}</option>)}
          </select>
        </div>
      )}
      <DataTable cols={cols} rows={data} loading={loading && !data} />

      <Modal open={open} onClose={() => setOpen(false)} wide title={editId ? "Modifier l'élève" : 'Ajouter un élève'} description="Les champs marqués * sont obligatoires.">
        <form onSubmit={submit}>
          <h3 className="mb-3 text-sm font-semibold text-ink">Informations personnelles</h3>
          <div className="mb-4"><PhotoPicker name={`${f.firstName} ${f.lastName}`} value={f.photo} onChange={(v: string | null) => setF({ ...f, photo: v ?? '' })} px={128} /></div>
          <div className="mb-6 grid gap-4 sm:grid-cols-2">
            <Field label="Prénom" required><input className={inp} value={f.firstName} onChange={set('firstName')} required /></Field>
            <Field label="Nom" required><input className={inp} value={f.lastName} onChange={set('lastName')} required /></Field>
            <Field label="Date de naissance" required><input className={inp} type="date" value={f.birthDate} onChange={set('birthDate')} required /></Field>
            <Field label="Genre"><select className={inp} value={f.gender} onChange={set('gender')}><option value="">Non précisé</option><option value="M">Garçon</option><option value="F">Fille</option></select></Field>
            <div className="sm:col-span-2"><Field label="Notes médicales (allergies, traitements...)"><textarea className={ta} value={f.medicalNotes} onChange={set('medicalNotes')} /></Field></div>
          </div>
          <h3 className="mb-3 text-sm font-semibold text-ink">Informations scolaires</h3>
          <div className="mb-6 grid gap-4 sm:grid-cols-2">
            <Field label="Matricule" required><input className={inp} value={f.matricule} onChange={set('matricule')} required /></Field>
            <Field label="Année d'entrée" required><input className={inp} value={f.entryYear} onChange={set('entryYear')} required /></Field>
            <Field label="Classe"><select className={inp} value={f.classId} onChange={set('classId')}><option value="">Sans classe</option>
              {classes.data?.map((c) => <option key={c.id} value={c.id}>{c.level} {c.section} ({c.schoolYear})</option>)}</select></Field>
            <Field label="Compte de connexion de l'élève"><select className={inp} value={f.userId} onChange={set('userId')}><option value="">Aucun</option>
              {pupils.data?.filter((p) => p.isActive).map((p) => <option key={p.id} value={p.id}>{p.lastName} {p.firstName} ({p.email})</option>)}</select></Field>
          </div>
          <h3 className="mb-3 text-sm font-semibold text-ink">Parents et responsables</h3>
          <FieldGroup label="Comptes parents liés">
            <CheckList items={(parents.data ?? []).filter((p) => p.isActive).map((p) => ({ id: p.id, label: `${p.lastName} ${p.firstName}`, sub: p.email }))}
              value={f.parentIds} onChange={(v: string[]) => setF({ ...f, parentIds: v })} empty={parents.loading ? 'Chargement...' : 'Aucun parent : créez-en dans Utilisateurs.'} />
          </FieldGroup>
          <ModalActions><Btn variant="secondary" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" loading={busy}>Enregistrer</Btn></ModalActions>
        </form>
      </Modal>
      <ConfirmDialog open={!!del} title="Supprimer cet élève ?" loading={busy} confirmLabel="Supprimer" onCancel={() => setDel(null)} onConfirm={remove}
        message={`${del?.firstName ?? ''} ${del?.lastName ?? ''} sera retiré des listes. Son historique (notes, paiements) est conservé.`} />
    </>
  );
}
