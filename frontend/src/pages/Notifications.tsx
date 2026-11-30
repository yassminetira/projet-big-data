import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useToast } from '../toast';
import { Icon } from '../icons';
import { Btn, Card, EmptyState, ErrorBanner, PageHeader, Skeleton, cx, useApi } from '../ui';

const ICON: Record<string, string> = { ANNOUNCEMENT: 'megaphone', ABSENCE: 'userx', JUSTIFICATION: 'check', MESSAGE: 'message', HOMEWORK: 'bookopen', SUBMISSION: 'upload', GRADE: 'clipboard', CORRECTION: 'file', EVENT: 'calendardays' };
const ago = (d: string) => {
  const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  if (m < 1) return "à l'instant";
  if (m < 60) return `il y a ${m} min`;
  if (m < 1440) return `il y a ${Math.floor(m / 60)} h`;
  return new Date(d).toLocaleDateString('fr-FR');
};

export default function Notifications() {
  const toast = useToast();
  const nav = useNavigate();
  const { data, error, loading, reload } = useApi<any[]>('/notifications');
  const unread = data?.filter((n) => !n.readAt).length ?? 0;

  const open = async (n: any) => {
    try { if (!n.readAt) await api(`/notifications/${n.id}/read`, { method: 'POST' }); } catch { /* ignore */ }
    if (n.link) nav(n.link); else reload();
  };
  const readAll = async () => {
    try { await api('/notifications/read-all', { method: 'POST' }); reload(); } catch (e: any) { toast.error(e.message); }
  };

  return (
    <>
      <PageHeader title="Notifications" count={unread ? `${unread} non lue(s)` : 'Tout est lu'}>
        {unread > 0 && <Btn variant="secondary" icon="check" onClick={readAll}>Tout marquer comme lu</Btn>}
      </PageHeader>
      <ErrorBanner msg={error} />
      <Card className="p-2 sm:p-2">
        {loading && !data && <div className="space-y-3 p-3"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div>}
        {data?.length === 0 && <EmptyState icon="bell" title="Aucune notification" text="Les annonces, absences et décisions apparaîtront ici." />}
        <ul>
          {data?.map((n) => (
            <li key={n.id}>
              <button onClick={() => open(n)} className="flex w-full items-start gap-3 rounded-lg p-3 text-left hover:bg-surface2">
                <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-lg', n.readAt ? 'bg-surface2 text-muted' : 'bg-brand/10 text-brand-text')}><Icon name={ICON[n.type] ?? 'bell'} /></span>
                <span className="min-w-0 flex-1">
                  <span className={cx('block text-sm', n.readAt ? 'text-muted' : 'font-semibold text-ink')}>{n.title}</span>
                  {n.body && <span className="block truncate text-xs text-muted">{n.body}</span>}
                  <span className="block text-xs text-muted">{ago(n.createdAt)}</span>
                </span>
                {!n.readAt && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand" aria-label="Non lue" />}
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
