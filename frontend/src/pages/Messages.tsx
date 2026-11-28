import { useState } from 'react';
import { api } from '../api';
import { useToast } from '../toast';
import { Avatar, Btn, Card, EmptyState, ErrorBanner, PageHeader, Skeleton, cx, fmtDate, useApi } from '../ui';
import { Icon } from '../icons';

export default function Messages() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<any[]>('/messages/inbox');
  const [open, setOpen] = useState<any>(null);

  const read = async (id: string) => {
    try { setOpen(await api(`/messages/${id}`)); reload(); } catch (e: any) { toast.error(e.message); }
  };
  const hide = async () => {
    try { await api(`/messages/${open.id}`, { method: 'DELETE' }); toast.success('Message masqué'); setOpen(null); reload(); }
    catch (e: any) { toast.error(e.message); }
  };

  return (
    <>
      <PageHeader title="Messagerie" count={`${data?.filter((r) => !r.readAt).length ?? 0} non lu(s)`} />
      <ErrorBanner msg={error} />
      <div className="grid gap-6 md:grid-cols-[360px_1fr]">
        <Card className={cx('p-2 sm:p-2', open && 'hidden md:block')}>
          {loading && !data && <div className="space-y-3 p-3"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>}
          {data?.length === 0 && <EmptyState icon="message" title="Boîte vide" text="Vos messages et notifications de paiement apparaîtront ici." />}
          <ul>
            {data?.map((r) => (
              <li key={r.id}>
                <button onClick={() => read(r.message.id)}
                  className={cx('flex w-full items-start gap-3 rounded-lg p-3 text-left hover:bg-surface2', open?.id === r.message.id && 'bg-surface2')}>
                  <Avatar name={`${r.message.sender.firstName} ${r.message.sender.lastName}`} />
                  <span className="min-w-0 flex-1">
                    <span className={cx('block truncate text-sm', r.readAt ? 'text-muted' : 'font-semibold text-ink')}>{r.message.subject}</span>
                    <span className="block truncate text-xs text-muted">{r.message.sender.firstName} {r.message.sender.lastName} · {fmtDate(r.message.sentAt)}</span>
                  </span>
                  {!r.readAt && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand" aria-label="Non lu" />}
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <Card className={cx(!open && 'hidden md:block')}>
          {!open ? <EmptyState icon="message" title="Sélectionnez un message" text="Choisissez une conversation dans la liste." /> : (
            <>
              <button onClick={() => setOpen(null)} className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink md:hidden"><Icon name="arrowLeft" size={16} />Retour</button>
              <div className="flex items-start justify-between gap-3">
                <div><h2 className="text-lg font-semibold text-ink">{open.subject}</h2>
                  <p className="mt-0.5 text-xs text-muted">De {open.sender.firstName} {open.sender.lastName} · {fmtDate(open.sentAt)}</p></div>
                <Btn variant="secondary" icon="trash" onClick={hide}>Masquer</Btn>
              </div>
              <pre className="mt-5 whitespace-pre-wrap font-sans text-sm leading-6 text-ink">{open.body}</pre>
              <p className="mt-6 border-t border-line pt-3 text-xs text-muted">Les messages envoyés sont immuables. Masquer retire seulement le message de votre boîte.</p>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
