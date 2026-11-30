import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useToast } from '../toast';
import { Icon } from '../icons';
import { CheckList, FieldGroup, Tabs, ta } from '../ui2';
import { Avatar, Btn, Card, ConfirmDialog, EmptyState, ErrorBanner, Field, Modal, ModalActions, PageHeader, ROLE_LABEL, Skeleton, cx, fmtDate, inp, useApi } from '../ui';

const nm = (p: any) => `${p.firstName} ${p.lastName}`;

function Compose({ state, onClose, onDone }: any) {
  const open = !!state;
  const draft = state?.draft;
  const preset = state?.preset;
  const toast = useToast();
  const rec = useApi<any[]>(open ? '/directory/recipients' : null);
  const [ids, setIds] = useState<string[]>([]);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState('');
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!state) return;
    setIds(draft ? draft.recipients.map((r: any) => r.userId) : preset?.recipientIds ?? []);
    setSubject(draft?.subject ?? preset?.subject ?? '');
    setBody(draft?.body ?? '');
  }, [state]);

  const save = async (send: boolean) => {
    if (!ids.length) return toast.error('Choisissez au moins un destinataire');
    setBusy(send ? 'send' : 'draft');
    try {
      const payload = { recipientIds: ids, subject, body };
      if (draft) {
        await api(`/messages/${draft.id}/draft`, { method: 'PATCH', body: payload });
        if (send) await api(`/messages/${draft.id}/send`, { method: 'POST' });
      } else {
        await api('/messages', { body: { ...payload, draft: !send } });
      }
      toast.success(send ? 'Message envoyé' : 'Brouillon enregistré');
      onDone();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(''); }
  };

  return (
    <Modal open={open} onClose={onClose} wide title={draft ? 'Modifier le brouillon' : 'Nouveau message'} description="Un message envoyé ne peut plus être modifié ni supprimé.">
      <form ref={form} onSubmit={(e) => { e.preventDefault(); save(true); }} className="space-y-4">
        <FieldGroup label="Destinataires" required>
          <CheckList items={(rec.data ?? []).map((p) => ({ id: p.id, label: nm(p), sub: ROLE_LABEL[p.role] }))} value={ids} onChange={setIds}
            empty={rec.loading ? 'Chargement...' : 'Aucun destinataire autorisé pour votre rôle'} />
        </FieldGroup>
        <Field label="Objet" required><input className={inp} value={subject} onChange={(e) => setSubject(e.target.value)} required maxLength={200} /></Field>
        <Field label="Message" required><textarea className={cx(ta, 'min-h-40')} value={body} onChange={(e) => setBody(e.target.value)} required maxLength={10000} /></Field>
        <ModalActions>
          <Btn variant="secondary" onClick={onClose}>Annuler</Btn>
          <Btn variant="secondary" loading={busy === 'draft'} onClick={() => { if (form.current?.reportValidity()) save(false); }}>Enregistrer le brouillon</Btn>
          <Btn type="submit" icon="send" loading={busy === 'send'}>Envoyer</Btn>
        </ModalActions>
      </form>
    </Modal>
  );
}

export default function Messages() {
  const toast = useToast();
  const [tab, setTab] = useState('inbox');
  const { data, error, loading, reload } = useApi<any[]>(`/messages/${tab}`);
  const [open, setOpen] = useState<any>(null);
  const [compose, setCompose] = useState<any>(null);
  const [delDraft, setDelDraft] = useState(false);

  const items = (data ?? []).map((r: any) => r.message
    ? { id: r.message.id, subject: r.message.subject, who: nm(r.message.sender), date: r.message.sentAt, unread: !r.readAt }
    : { id: r.id, subject: r.subject, who: `À : ${(r.recipients ?? []).map((x: any) => nm(x.user)).join(', ')}`, date: r.sentAt ?? r.createdAt, unread: false });

  const view = async (id: string) => {
    try { setOpen(await api(`/messages/${id}`)); if (tab === 'inbox') reload(); } catch (e: any) { toast.error(e.message); }
  };
  const changeTab = (t: string) => { setTab(t); setOpen(null); };
  const after = () => { setCompose(null); setOpen(null); reload(); };
  const hide = async () => {
    try { await api(`/messages/${open.id}`, { method: 'DELETE' }); toast.success('Message masqué'); after(); } catch (e: any) { toast.error(e.message); }
  };
  const sendDraft = async () => {
    try { await api(`/messages/${open.id}/send`, { method: 'POST' }); toast.success('Message envoyé'); after(); } catch (e: any) { toast.error(e.message); }
  };
  const removeDraft = async () => {
    try { await api(`/messages/${open.id}/draft`, { method: 'DELETE' }); toast.success('Brouillon supprimé'); setDelDraft(false); after(); } catch (e: any) { toast.error(e.message); setDelDraft(false); }
  };

  return (
    <>
      <PageHeader title="Messagerie" count={`${items.length} message(s)`}><Btn icon="plus" onClick={() => setCompose({})}>Nouveau message</Btn></PageHeader>
      <ErrorBanner msg={error} />
      <Tabs value={tab} onChange={changeTab} tabs={[{ value: 'inbox', label: 'Reçus' }, { value: 'sent', label: 'Envoyés' }, { value: 'drafts', label: 'Brouillons' }]} />
      <div className="grid gap-6 md:grid-cols-[360px_1fr]">
        <Card className={cx('p-2 sm:p-2', open && 'hidden md:block')}>
          {loading && !data && <div className="space-y-3 p-3"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>}
          {data?.length === 0 && <EmptyState icon="message" title="Aucun message" text={tab === 'inbox' ? 'Vos messages et notifications de paiement apparaîtront ici.' : tab === 'sent' ? "Vous n'avez encore rien envoyé." : "Aucun brouillon."} />}
          <ul>
            {items.map((m) => (
              <li key={m.id}>
                <button onClick={() => view(m.id)} className={cx('flex w-full items-start gap-3 rounded-lg p-3 text-left hover:bg-surface2', open?.id === m.id && 'bg-surface2')}>
                  <Avatar name={m.who.replace('À : ', '')} />
                  <span className="min-w-0 flex-1">
                    <span className={cx('block truncate text-sm', m.unread ? 'font-semibold text-ink' : 'text-muted')}>{m.subject}</span>
                    <span className="block truncate text-xs text-muted">{m.who} · {fmtDate(m.date)}</span>
                  </span>
                  {m.unread && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand" aria-label="Non lu" />}
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <Card className={cx(!open && 'hidden md:block')}>
          {!open ? <EmptyState icon="message" title="Sélectionnez un message" text="Choisissez une conversation dans la liste." /> : (
            <>
              <button onClick={() => setOpen(null)} className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink md:hidden"><Icon name="arrowLeft" size={16} />Retour</button>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-ink">{open.subject}</h2>
                  <p className="mt-0.5 text-xs text-muted">De {nm(open.sender)} · {open.sentAt ? fmtDate(open.sentAt) : 'Brouillon'}</p>
                  <p className="mt-0.5 text-xs text-muted">À : {open.recipients.map((r: any) => nm(r.user)).join(', ')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {tab === 'inbox' && <Btn variant="secondary" icon="send" onClick={() => setCompose({ preset: { recipientIds: [open.senderId], subject: `Re: ${open.subject}` } })}>Répondre</Btn>}
                  {tab === 'inbox' && <Btn variant="secondary" icon="trash" onClick={hide}>Masquer</Btn>}
                  {tab === 'drafts' && <Btn variant="secondary" icon="edit" onClick={() => setCompose({ draft: open })}>Modifier</Btn>}
                  {tab === 'drafts' && <Btn variant="secondary" icon="trash" onClick={() => setDelDraft(true)}>Supprimer</Btn>}
                  {tab === 'drafts' && <Btn icon="send" onClick={sendDraft}>Envoyer</Btn>}
                </div>
              </div>
              <pre className="mt-5 whitespace-pre-wrap font-sans text-sm leading-6 text-ink">{open.body}</pre>
              <p className="mt-6 border-t border-line pt-3 text-xs text-muted">Les messages envoyés sont immuables. Masquer retire seulement le message de votre boîte.</p>
            </>
          )}
        </Card>
      </div>
      <Compose state={compose} onClose={() => setCompose(null)} onDone={after} />
      <ConfirmDialog open={delDraft} title="Supprimer ce brouillon ?" confirmLabel="Supprimer" onCancel={() => setDelDraft(false)} onConfirm={removeDraft} message="Le brouillon sera définitivement supprimé." />
    </>
  );
}
