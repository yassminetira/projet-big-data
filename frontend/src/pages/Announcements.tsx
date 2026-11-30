import { FormEvent, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../toast';
import { ta } from '../ui2';
import { Avatar, Badge, Btn, Card, EmptyState, ErrorBanner, Field, Modal, ModalActions, PageHeader, Skeleton, fmtDate, inp, useApi } from '../ui';

const AUD: Record<string, string> = { ALL: 'Tout le monde', PARENTS: 'Parents', TEACHERS: 'Enseignants', STUDENTS: 'Élèves', STAFF: 'Personnel' };
const blank = { title: '', body: '', audience: 'ALL', important: false, correctsId: '' };

export default function Announcements() {
  const { user } = useAuth();
  const toast = useToast();
  const admin = user.role === 'ADMIN';
  const { data, error, loading, reload } = useApi<any[]>('/announcements');
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<any>(blank);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      await api('/announcements', { body: { title: f.title.trim(), body: f.body, audience: f.audience, important: f.important, ...(f.correctsId ? { correctsId: f.correctsId } : {}) } });
      toast.success('Annonce publiée'); setOpen(false); setF(blank); reload();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="Annonces" count={`${data?.length ?? 0} annonce(s)`}>{admin && <Btn icon="plus" onClick={() => { setF(blank); setOpen(true); }}>Nouvelle annonce</Btn>}</PageHeader>
      <ErrorBanner msg={error} />
      {loading && !data && <div className="space-y-4"><Skeleton className="h-28" /><Skeleton className="h-28" /></div>}
      {data?.length === 0 && <Card><EmptyState icon="megaphone" title="Aucune annonce" text={admin ? 'Publiez votre première annonce.' : "Les annonces de l'établissement apparaîtront ici."} /></Card>}
      <div className="space-y-4">
        {data?.map((a) => (
          <Card key={a.id}>
            <div className="flex flex-wrap items-center gap-2">
              {a.important && <Badge tone="warn">Important</Badge>}
              {a.correctsId && <Badge tone="info">Correctif</Badge>}
              {admin && <Badge tone="neutral">{AUD[a.audience]}</Badge>}
            </div>
            <h2 className="mt-2 text-lg font-semibold text-ink">{a.title}</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-ink">{a.body}</p>
            <div className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-xs text-muted">
              <Avatar name={`${a.author.firstName} ${a.author.lastName}`} size={24} />{a.author.firstName} {a.author.lastName} · {fmtDate(a.createdAt)}
            </div>
          </Card>
        ))}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} wide title="Nouvelle annonce" description="Une annonce publiée ne peut plus être modifiée ni supprimée. En cas d'erreur, publiez un correctif.">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Titre" required><input className={inp} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required maxLength={200} /></Field>
          <Field label="Message" required><textarea className={`${ta} min-h-40`} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} required maxLength={10000} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Destinataires" required><select className={inp} value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })}>
              {Object.entries(AUD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Corrige l'annonce (facultatif)"><select className={inp} value={f.correctsId} onChange={(e) => setF({ ...f, correctsId: e.target.value })}>
              <option value="">Aucune</option>{data?.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</select></Field>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm text-ink">
            <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={f.important} onChange={(e) => setF({ ...f, important: e.target.checked })} />
            Marquer comme importante
          </label>
          <ModalActions><Btn variant="secondary" onClick={() => setOpen(false)}>Annuler</Btn><Btn type="submit" icon="send" loading={busy}>Publier</Btn></ModalActions>
        </form>
      </Modal>
    </>
  );
}
